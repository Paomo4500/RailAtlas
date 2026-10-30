"""Local-only, transactional Git integration. No push, deployment, reset or stash."""
from pathlib import Path
import argparse
import contextlib
import datetime
import json
import os
import shutil
import subprocess
import sys
import tempfile
from database import ROOT, DataError, assemble, dump, read_json, write_aggregate

class WorkflowError(RuntimeError):
    pass

def git(*args, cwd=ROOT, check=True):
    p = subprocess.run(['git',*map(str,args)],cwd=cwd,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if check and p.returncode:
        raise WorkflowError(p.stderr.strip() or p.stdout.strip() or f'git failed: {args}')
    return p.stdout.strip()

def require(condition, message):
    if not condition: raise WorkflowError(message)

def clean(path):
    require(not git('status','--porcelain','--untracked-files=all',cwd=path),f'Uncommitted changes in {path}; commit your own work first. Nothing stashed or overwritten.')

def common_dir(root):
    return Path(git('rev-parse','--path-format=absolute','--git-common-dir',cwd=root))

@contextlib.contextmanager
def integration_lock(root):
    # flock is released automatically on crash; the file itself can remain.
    import fcntl
    with (common_dir(root)/'railatlas-integration.lock').open('a') as f:
        try: fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError: raise WorkflowError('Another integration is running')
        try: yield
        finally: fcntl.flock(f,fcntl.LOCK_UN)

def changed(root, base, tip):
    # -z handles whitespace safely, --no-renames exposes deletion/creation.
    raw = subprocess.check_output(['git','diff','--name-status','--no-renames','-z',base,tip,'--'],cwd=root).decode()
    parts=raw.split('\0');return [(parts[i],parts[i+1]) for i in range(0,len(parts)-1,2)]

def check_permissions(root, base, tip, role):
    changes = changed(root,base,tip)
    for status, path in changes:
        if role['mode'] == 'frontend':
            allowed = path in role['allowedFiles'] or any(path.startswith(prefix) for prefix in role['allowedDirectories'])
            require(allowed, f'Agent C: forbidden data/config/generated/governance file: {path}')
            require(status in ('A','M','D'), f'Agent C: unsupported change {status} {path}')
            require(not (status == 'D' and path in role['allowedFiles']), f'Agent C: cannot delete required entry point {path}')
            if status != 'D':
                filemode = git('ls-tree',tip,'--',path,cwd=root).split()[0]
                require(filemode in ('100644','100755'), f'Agent C: symlink/submodule forbidden: {path}')
            continue
        require(path.startswith('data/vehicles/') and path.count('/')==2 and path.endswith('.json'),f'{role["mode"]}: forbidden shared/generated/UI file: {path}')
        mid=Path(path).stem
        if role['mode']=='existing':
            require(status=='M' and mid in role['assignedIds'],f'Agent A may only modify assigned existing vehicles: {status} {path}')
        elif role['mode']=='new':
            require(status=='A',f'Agent B may only add new vehicles: {status} {path}')
        else:
            raise WorkflowError(f'Unknown agent mode {role["mode"]}')
        # Reading committed blobs prevents validation against a dirty checkout.
        try:
            blob=json.loads(git('show',f'{tip}:{path}',cwd=root))
        except ValueError as e:
            raise WorkflowError(f'{path}: invalid committed JSON: {e}') from e
        require(blob['model']['s']==mid and blob['model']['sr']==mid and blob['series']['s']==mid and blob['series']['ms']==[mid],f'{path}: stable identity changed')
        if status=='M':
            old=json.loads(git('show',f'{base}:{path}',cwd=root))
            require(old['model']['s']==blob['model']['s'],f'{path}: existing ID changed')
    return {p for _,p in changes}

def worktrees(root):
    result=[]
    for block in git('worktree','list','--porcelain',cwd=root).split('\n\n'):
        entry={}
        for line in block.splitlines():
            k,_,v=line.partition(' ');entry[k]=v
        if entry:result.append(entry)
    return result

def agent_path(root, key):
    return root.parent/'RailAtlas-agents'/('agent-'+key)

def setup(root):
    require(git('branch','--show-current',cwd=root)=='main','Run setup in integration main checkout')
    clean(root)
    config=read_json(root/'config/agents.json')
    for key,role in config['agents'].items():
        branch=role['branch'];path=agent_path(root,key)
        existing=next((w for w in worktrees(root) if w.get('branch')=='refs/heads/'+branch),None)
        if existing:
            require(Path(existing['worktree']).resolve()==path.resolve(),f'{branch} already checked out at {existing["worktree"]}')
        else:
            require(not path.exists(),f'Path already exists: {path}')
            path.parent.mkdir(exist_ok=True)
            found=subprocess.run(['git','show-ref','--verify','--quiet','refs/heads/'+branch],cwd=root).returncode==0
            git('worktree','add',*([str(path),branch] if found else ['-b',branch,str(path),'HEAD']),cwd=root)
        print(f'{key.upper()}: {branch} -> {path}')
    print('Worktrees ready. Each has its own files and index. Shared Git object storage is intentional.')

def merge(root, keys):
    require(git('branch','--show-current',cwd=root)=='main','Merge must run in integration main checkout')
    with integration_lock(root):
        clean(root)
        config=read_json(root/'config/agents.json')['agents']
        require(len(keys)==len(set(keys)) and all(k in config for k in keys),'Unknown or repeated agent')
        main=git('rev-parse','HEAD',cwd=root);targets=[];seen=set()
        for key in keys:
            role=config[key];branch=role['branch'];tip=git('rev-parse','--verify',f'{branch}^{{commit}}',cwd=root)
            for wt in worktrees(root):
                if wt.get('branch')=='refs/heads/'+branch:clean(Path(wt['worktree']))
            base=git('merge-base',main,tip,cwd=root)
            require(base,'No common ancestor')
            paths=check_permissions(root,base,tip,role)
            if not paths:continue
            require(not(paths & seen),f'Two agents touched the same file: {sorted(paths & seen)}')
            main_paths={p for _,p in changed(root,base,main)}
            require(not(paths & main_paths),f'File changed on main too; manual review required: {sorted(paths & main_paths)}')
            seen |= paths; targets.append((key,branch,tip))
        if not targets:
            print('No committed agent changes to merge.');return
        temp=Path(tempfile.mkdtemp(prefix='railatlas-integration-'));checkout=temp/'candidate'
        try:
            git('worktree','add','--detach',checkout,main,cwd=root)
            for key,branch,tip in targets:
                git('merge','--no-ff','--no-edit','-m',f'Integrate RailAtlas agent {key.upper()}',tip,cwd=checkout)
            # All mutations above occur in a temporary worktree. Main has not moved.
            data,report=write_aggregate(checkout)
            subprocess.run(['node','--check','app.js'],cwd=checkout,check=True)
            subprocess.run(['node','check.mjs'],cwd=checkout,check=True)
            subprocess.run(['node','tests/ui-logic.mjs'],cwd=checkout,check=True)
            if any(config[key]['mode'] == 'frontend' for key,_,_ in targets):
                subprocess.run([sys.executable,'build.py'],cwd=checkout,check=True)
                for test in sorted((checkout/'tests/frontend').glob('*.test.mjs')):
                    subprocess.run(['node','--test',str(test)],cwd=checkout,check=True)
            after=git('rev-parse','HEAD',cwd=checkout)
            # Verify the source branches and all checked-out working directories again.
            require(git('rev-parse','HEAD',cwd=root)==main,'Main changed during validation; retry')
            clean(root)
            for key,branch,tip in targets:
                require(git('rev-parse',branch,cwd=root)==tip,f'{branch} changed during validation; retry')
                for wt in worktrees(root):
                    if wt.get('branch')=='refs/heads/'+branch:clean(Path(wt['worktree']))
            tag='railatlas/rollback-'+datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
            git('tag',tag,main,cwd=root)
            git('merge','--ff-only',after,cwd=root)
            write_aggregate(root)
            print(f'MERGE PASS: {report["models"]} vehicles, {report["photos"]} photos. Rollback: {tag}')
            print('HTML was not built or deployed. Run Build.command to build the validated site.')
        finally:
            git('worktree','remove','--force',checkout,cwd=root,check=False)
            shutil.rmtree(temp,ignore_errors=True)

def sync(root):
    """Move clean, fully integrated agent branches forward; never resets in-progress work."""
    clean(root)
    for key,role in read_json(root/'config/agents.json')['agents'].items():
        path=agent_path(root,key);clean(path)
        head=git('rev-parse','HEAD',cwd=path)
        p=subprocess.run(['git','merge-base','--is-ancestor',head,'main'],cwd=root)
        require(p.returncode==0,f'Agent {key} has unmerged commits; merge first')
    for key in read_json(root/'config/agents.json')['agents']:
        git('merge','--ff-only','main',cwd=agent_path(root,key));write_aggregate(agent_path(root,key))
    print('All clean agent worktrees synced to main.')

def recover(root, ref):
    sha=git('rev-parse','--verify',f'{ref}^{{commit}}',cwd=root)
    parent=root.parent/'RailAtlas-recovery';parent.mkdir(exist_ok=True)
    path=parent/(sha[:12]+'-'+datetime.datetime.now().strftime('%H%M%S%f'))
    git('worktree','add','--detach',path,sha,cwd=root)
    print(f'Recovered version at {path}; current main and agent files unchanged.')

def main():
    parser=argparse.ArgumentParser();sub=parser.add_subparsers(dest='command',required=True)
    sub.add_parser('setup');p=sub.add_parser('merge');p.add_argument('agents',nargs='*',default=[])
    sub.add_parser('sync');p=sub.add_parser('recover');p.add_argument('ref')
    args=parser.parse_args();root=ROOT
    if args.command=='setup':setup(root)
    elif args.command=='merge':merge(root,args.agents or list(read_json(root/'config/agents.json')['agents']))
    elif args.command=='sync':sync(root)
    elif args.command=='recover':recover(root,args.ref)

if __name__=='__main__':
    try:main()
    except (WorkflowError,DataError,ValueError,KeyError,TypeError,OSError,subprocess.CalledProcessError) as e:
        print(f'STOPPED: {e}\nNo deployment performed. Inspect the reported branch and fix it before retrying.',file=sys.stderr);sys.exit(1)
