// Async imports preserve this CLI entry point without require().
(async () => {
// Run after retrieving the three official catalog pages into /tmp/aurora-*.html.
const fs=(await import('node:fs'));
const ts=(await import('typescript')).default;
const source=fs.readFileSync('src/lib/aurora/knowledge-parser.ts','utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function('require','module','exports',compiled)(require,mod,mod.exports);
const {parseLegalCatalog,parseStateCatalog}=mod.exports;
const laws=parseLegalCatalog(fs.readFileSync('/tmp/aurora-leyes.html','utf8'),'ley');
const rules=parseLegalCatalog(fs.readFileSync('/tmp/aurora-reglamentos.html','utf8'),'reglamento');
const states=parseStateCatalog(fs.readFileSync('/tmp/aurora-estados.html','utf8'));
if(laws.length<250||rules.length<50||states.length!==32)throw Error('Catalog changed; review before replacing snapshot');
const snapshot={checked_on:'2026-12-20',entries:[...laws,...rules],states};
fs.writeFileSync('src/lib/aurora/knowledge-snapshot.json',JSON.stringify(snapshot,null,2)+'\n');
console.log({laws:laws.length,rules:rules.length,states:states.length,hr:snapshot.entries.filter(i=>i.hr).length});

})().catch(error => { console.error(error); process.exitCode = 1; });
