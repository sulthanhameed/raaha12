import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
for(const base of ['', 'frontend']) {
  test(`Vercel ${base || 'repository root'} layout points to the built app`,()=>{
    const dir=path.join(root,base);
    const config=JSON.parse(readFileSync(path.join(dir,'vercel.json'),'utf8'));
    assert.equal(config.framework,'vite');
    assert.equal(config.buildCommand,'npm run build');
    assert.match(config.installCommand,/npm ci/);
    assert.match(config.installCommand,/--include=dev/);
    const output=path.resolve(dir,config.outputDirectory);
    assert.equal(output,path.join(root,'frontend/dist'));
    assert.ok(existsSync(path.join(output,'index.html')),'Run npm run build first');
    for(const asset of ['videos/raaha-scroll.mp4','images/raaha-mark.png','images/food/shawarma.jpg']) {
      assert.ok(existsSync(path.join(output,asset)),`Missing deployed asset: ${asset}`);
    }
    const html=readFileSync(path.join(output,'index.html'),'utf8');
    assert.match(html,/jqaxfarrjchibzlaaaor\.supabase\.co/);
    assert.doesNotMatch(html,/src=["']\/src\//,'Source entrypoint must be compiled');
  });
}
