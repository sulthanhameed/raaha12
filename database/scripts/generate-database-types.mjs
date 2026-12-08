import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
const project=JSON.parse(readFileSync(new URL('../supabase/project.json',import.meta.url),'utf8'));
const target=new URL('../../frontend/src/supabase/database.types.ts',import.meta.url);
try {
 const output=execFileSync('supabase',['gen','types','typescript','--project-id',project.projectRef,'--schema','public'],{encoding:'utf8',stdio:['ignore','pipe','inherit'],timeout:120000,maxBuffer:10*1024*1024});
 if(!/export type Database\s*=/.test(output))throw Error('The CLI did not return database types.');
 const temporary=new URL(`${target.href}.tmp`);
 writeFileSync(temporary,output);renameSync(temporary,target);
 console.log(`Generated database types for ${project.projectRef}. Review before wiring createClient<Database>.`);
} catch(error) {
 console.error(error.code==='ENOENT'?'Install the official Supabase CLI, authenticate locally, and retry.':`Database type generation failed (${error.code||error.status||'invalid output'}). Existing types were not changed.`);
 process.exitCode=1;
}
