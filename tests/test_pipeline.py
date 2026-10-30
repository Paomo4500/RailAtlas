"""Integration scenarios use disposable repositories; no fake data enters the project."""
from pathlib import Path
import contextlib
import copy
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from database import ROOT, assemble, dump, DataError, read_json, write_aggregate
from workflow import git, merge, setup, sync, recover, WorkflowError

def save(path,value):path.write_text(dump(value))

def commit(root,message='test fixture'):
    git('add','.',cwd=root);git('commit','-qm',message,cwd=root)

def new_vehicle(root,mid='zz-test-9000'):
    r=read_json(root/'data/vehicles/cr400af.json')
    m,s=r['model'],r['series'];m.update(s=mid,sr=mid,c=mid.upper(),n='测试型号 '+mid,e='Test Vehicle '+mid,al=[],rel=[],sc=[['Test fixture source','Test only','https://example.com/test']])
    m['specSources']={k:['https://example.com/test'] for k in m['sp']}
    s.update(s=mid,n=m['n'],e=m['e'],ms=[mid],family=None,familyNames=[],sm=m['sm'])
    save(root/'data/vehicles'/f'{mid}.json',r)

class PipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory(prefix='railatlas-tests-')
        cls.base=Path(cls.tmp.name)/'base'
        shutil.copytree(ROOT,cls.base,ignore=shutil.ignore_patterns('.git','__pycache__','dist','reports','releases','node_modules','data.json','.openai'))
        # Rebuild immutable migration fixtures so this suite still works after real A/B updates.
        baseline=read_json(cls.base/'tests/fixtures/baseline-data.json')
        shutil.rmtree(cls.base/'data/vehicles');(cls.base/'data/vehicles').mkdir()
        pages={s['s']:s for s in baseline['series']}
        for m in baseline['models']:
            save(cls.base/'data/vehicles'/f'{m["s"]}.json',{'schemaVersion':1,'model':m,'series':pages[m['sr']]})
        save(cls.base/'data/catalog.json',{k:v for k,v in baseline.items() if k not in ('models','series')})
        save(cls.base/'config/identity-lock.json',{'schemaVersion':1,'modelOrder':[m['s'] for m in baseline['models']],'seriesOrder':[s['s'] for s in baseline['series']]})
        save(cls.base/'config/agents.json',{'schemaVersion':1,'agents':{'a':{'branch':'agents/existing','mode':'existing','assignedIds':[m['s'] for m in baseline['models']]},'b':{'branch':'agents/new','mode':'new','assignedIds':[]}}})
        config=read_json(cls.base/'config/agents.json')
        config['agents']['c']=read_json(ROOT/'config/agents.json')['agents']['c']
        save(cls.base/'config/agents.json',config)
        git('init','-b','main',cwd=cls.base)
        git('config','user.name','RailAtlas Test',cwd=cls.base);git('config','user.email','test@example.invalid',cwd=cls.base)
        commit(cls.base)
    @classmethod
    def tearDownClass(cls):cls.tmp.cleanup()
    def setUp(self):
        self.case=Path(tempfile.mkdtemp(dir=self.tmp.name));self.root=self.case/'RailAtlas'
        git('clone','--no-hardlinks',self.base,self.root,cwd=self.case)
        git('config','user.name','RailAtlas Test',cwd=self.root);git('config','user.email','test@example.invalid',cwd=self.root)
        self.before=git('rev-parse','HEAD',cwd=self.root)
    def tearDown(self):shutil.rmtree(self.case)
    def agents(self):
        with contextlib.redirect_stdout(io.StringIO()):setup(self.root)
        return self.case/'RailAtlas-agents/agent-a',self.case/'RailAtlas-agents/agent-b'
    def edit(self,root,field='sm',value='Test-only updated description'):
        path=root/'data/vehicles/cr400af.json';r=read_json(path);r['model'][field]=value;save(path,r)
    def stopped(self,fn):
        before=git('rev-parse','HEAD',cwd=self.root)
        with self.assertRaises((WorkflowError,DataError,subprocess.CalledProcessError)):fn()
        self.assertEqual(before,git('rev-parse','HEAD',cwd=self.root))
        self.assertEqual('',git('status','--porcelain',cwd=self.root))
    def test_frontend_parallel_merge_and_local_build(self):
        a,b=self.agents();c=self.case/'RailAtlas-agents/agent-c'
        self.edit(a);commit(a);new_vehicle(b);commit(b)
        p=c/'styles.css';p.write_text(p.read_text()+'\n/* test-only frontend change */\n');commit(c)
        result=subprocess.run([sys.executable,'build.py'],cwd=c,capture_output=True)
        self.assertEqual(0,result.returncode,result.stderr.decode())
        merge(self.root,['a','b','c']);self.assertIn('test-only frontend change',(self.root/'styles.css').read_text())
        self.assertEqual(60,assemble(self.root)[1]['models']);sync(self.root)
    def test_frontend_cannot_edit_data_or_validation_rules(self):
        self.agents();c=self.case/'RailAtlas-agents/agent-c'
        for name in ['data/vehicles/cr400af.json','scripts/database.py','config/agents.json','tests/ui-logic.mjs','AGENTS.md']:
            p=c/name;original=p.read_text();p.write_text(original+'\n');commit(c)
            self.stopped(lambda:merge(self.root,['c']))
            git('revert','--no-edit','HEAD',cwd=c)
    def test_frontend_same_file_conflict(self):
        self.agents();c=self.case/'RailAtlas-agents/agent-c'
        for root in [c,self.root]:
            p=root/'styles.css';p.write_text(p.read_text()+f'\n/* test-only {root.name} */\n');commit(root)
        self.stopped(lambda:merge(self.root,['c']))
    def test_frontend_cannot_delete_entry_or_add_symlink(self):
        self.agents();c=self.case/'RailAtlas-agents/agent-c'
        (c/'app.js').unlink();commit(c);self.stopped(lambda:merge(self.root,['c']))
        git('revert','--no-edit','HEAD',cwd=c)
        (c/'assets').mkdir();(c/'assets/link').symlink_to('../data/catalog.json');commit(c)
        self.stopped(lambda:merge(self.root,['c']))
    def test_lossless_migration(self):
        data,report=assemble(self.root);self.assertEqual(read_json(self.root/'tests/fixtures/baseline-data.json'),data)
        self.assertEqual((59,590,279,1210),(report['models'],report['photos'],report['sources'],report['parameters']))
    def test_successful_parallel_merge_and_repeat(self):
        a,b=self.agents();self.edit(a);commit(a);new_vehicle(b);commit(b)
        merge(self.root,['a','b']);d,r=assemble(self.root)
        self.assertEqual(60,r['models']);self.assertIn('zz-test-9000',[m['s'] for m in d['models']])
        self.assertFalse((self.root/'dist/index.html').exists())
        self.assertTrue(git('tag','--list','railatlas/rollback-*',cwd=self.root))
        merge(self.root,['a','b']);sync(self.root)
        self.assertEqual(git('rev-parse','HEAD',cwd=self.root),git('rev-parse','HEAD',cwd=a))
    def test_duplicate_id_rejected_and_main_untouched(self):
        a,b=self.agents();new_vehicle(b);p=b/'data/vehicles/zz-test-9000.json';r=read_json(p);r['model']['s']='cr400af';save(p,r);commit(b)
        self.stopped(lambda:merge(self.root,['b']))
    def test_duplicate_code_and_alias_rejected(self):
        for field,value in [('c','CR400AF'),('al',['CR400AF'])]:
            new_vehicle(self.root);p=self.root/'data/vehicles/zz-test-9000.json';r=read_json(p);r['model'][field]=value;save(p,r)
            with self.assertRaises(DataError):assemble(self.root)
            p.unlink()
    def test_bad_json_and_missing_required_field(self):
        a,b=self.agents();new_vehicle(b);p=b/'data/vehicles/zz-test-9000.json';p.write_text('{broken');commit(b)
        self.stopped(lambda:merge(self.root,['b']))
        p=self.root/'data/vehicles/cr400af.json';r=read_json(p);del r['model']['n'];save(p,r)
        with self.assertRaises(DataError):assemble(self.root)
    def test_invalid_reference(self):
        a,b=self.agents();new_vehicle(b);p=b/'data/vehicles/zz-test-9000.json';r=read_json(p);r['model']['rel']=['does-not-exist'];save(p,r);commit(b)
        self.stopped(lambda:merge(self.root,['b']))
    def test_same_vehicle_on_main_conflicts_even_different_fields(self):
        a,b=self.agents();self.edit(a,'sm');commit(a);self.edit(self.root,'ov');commit(self.root)
        self.stopped(lambda:merge(self.root,['a']))
    def test_same_vehicle_two_existing_agents(self):
        config=read_json(self.root/'config/agents.json');config['agents']['b']['mode']='existing';config['agents']['b']['assignedIds']=['cr400af'];save(self.root/'config/agents.json',config);commit(self.root)
        a,b=self.agents();self.edit(a,'sm');commit(a);self.edit(b,'ov');commit(b)
        self.stopped(lambda:merge(self.root,['a','b']))
    def test_agent_permissions_and_stable_ids(self):
        a,b=self.agents();self.edit(b);commit(b);self.stopped(lambda:merge(self.root,['b']))
        new_vehicle(a);commit(a);self.stopped(lambda:merge(self.root,['a']))
    def test_shared_file_and_generated_file_forbidden(self):
        a,b=self.agents();(a/'styles.css').write_text('test');commit(a);self.stopped(lambda:merge(self.root,['a']))
        (b/'data.json').write_text('{}');git('add','-f','data.json',cwd=b);git('commit','-qm','forbidden generated file',cwd=b);self.stopped(lambda:merge(self.root,['b']))
    def test_dirty_agent_work_preserved(self):
        a,b=self.agents();self.edit(a);commit(a);p=a/'notes.txt';p.write_text('uncommitted work')
        self.stopped(lambda:merge(self.root,['a']));self.assertEqual('uncommitted work',p.read_text())
    def test_dirty_main_preserved(self):
        a,b=self.agents();self.edit(a);commit(a);p=self.root/'notes.txt';p.write_text('user work')
        with self.assertRaises(WorkflowError):merge(self.root,['a'])
        self.assertEqual(self.before,git('rev-parse','HEAD',cwd=self.root));self.assertEqual('user work',p.read_text())
    def test_deletion_id_change_and_duplicate_json_key(self):
        p=self.root/'data/vehicles/cr400af.json';r=read_json(p);p.unlink()
        with self.assertRaises(DataError):assemble(self.root)
        r['model']['s']='cn-renamed';r['model']['sr']='cn-renamed';r['series']['s']='cn-renamed';r['series']['ms']=['cn-renamed'];save(p.with_name('cn-renamed.json'),r)
        with self.assertRaises(DataError):assemble(self.root)
        p.write_text('{"schemaVersion":1,"schemaVersion":2}')
        with self.assertRaises(DataError):read_json(p)
    def test_new_country_and_spec_inline_without_shared_changes(self):
        new_vehicle(self.root);p=self.root/'data/vehicles/zz-test-9000.json';r=read_json(p)
        r['model']['ct']=[['ZZ',1]];r['model']['sp']['test_parameter']=[1];r['model']['specSources']['test_parameter']=['https://example.com/test']
        r['entities']={'countries':[{'c':'ZZ','n':'测试地区','o':1000}], 'specDefs':[{'k':'test_parameter','n':'测试参数','u':'mm','g':'basic','a':'all','o':1000,'t':'number'}]};save(p,r)
        d,_=assemble(self.root);self.assertIn('ZZ',[c['c'] for c in d['countries']])
    def test_known_shared_brand_alias_is_reported(self):
        new_vehicle(self.root);p=self.root/'data/vehicles/zz-test-9000.json';r=read_json(p);r['model']['al']=['Fuxing'];save(p,r)
        _,report=assemble(self.root);self.assertTrue(any('shared brand/family alias fuxing' in w for w in report['warnings']))
    def test_nonfinite_exponent_rejected(self):
        p=self.root/'data/vehicles/cr400af.json';p.write_text(p.read_text().replace('1435','1e999',1))
        with self.assertRaises(DataError):assemble(self.root)
    def test_unknown_operator_and_missing_parameter_citation(self):
        self.edit(self.root,'op',[['nonexistent-operator',2020]])
        with self.assertRaises(DataError):assemble(self.root)
        git('restore','data/vehicles/cr400af.json',cwd=self.root)
        p=self.root/'data/vehicles/cr400af.json';r=read_json(p);r['model']['sp']['speed_operating']=[351];save(p,r)
        with self.assertRaises(DataError):assemble(self.root)
    def test_build_invalid_data_does_not_overwrite_html(self):
        d=self.root/'dist';d.mkdir();p=d/'index.html';p.write_text('prior valid HTML')
        self.edit(self.root,'cat','missing-category')
        result=subprocess.run([sys.executable,'build.py'],cwd=self.root,capture_output=True)
        self.assertNotEqual(0,result.returncode);self.assertEqual('prior valid HTML',p.read_text())
    def test_data_agent_cannot_build_html(self):
        a,b=self.agents()
        for path in (a,b):
            result=subprocess.run([sys.executable,'build.py'],cwd=path,capture_output=True)
            self.assertNotEqual(0,result.returncode);self.assertFalse((path/'dist/index.html').exists())
    def test_recovery_is_nondestructive(self):
        recover(self.root,self.before);self.assertEqual(self.before,git('rev-parse','HEAD',cwd=self.root));self.assertEqual('',git('status','--porcelain',cwd=self.root))
    def test_conflicting_registry_definitions(self):
        new_vehicle(self.root);p=self.root/'data/vehicles/zz-test-9000.json';r=read_json(p);r['entities']={'countries':[{'c':'CN','n':'wrong'}]};save(p,r)
        with self.assertRaises(DataError):assemble(self.root)

if __name__=='__main__':unittest.main(verbosity=2)
