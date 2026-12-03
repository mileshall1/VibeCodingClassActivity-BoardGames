// Include the real Node server in the same report as browser application code.
if(process.env.BATTLESHIP_COVERAGE){
  const fs=require('node:fs');
  const path=require('node:path');
  const Module=require('node:module');
  const {createInstrumenter}=require('istanbul-lib-instrument');
  const filenames=new Set(['server.cjs','room-store.cjs','room-rules.cjs'].map(file=>path.resolve(__dirname,'..',file)));
  const original=Module._extensions['.cjs']||Module._extensions['.js'];
  Module._extensions['.cjs']=(module,file)=>{
    if(filenames.has(file)){
      const source=createInstrumenter().instrumentSync(fs.readFileSync(file,'utf8'),file);
      module._compile(source,file);
    }else original(module,file);
  };
  process.on('exit',()=>{
    if(global.__coverage__)fs.writeFileSync(path.join(process.env.BATTLESHIP_COVERAGE,process.pid+'-server.json'),JSON.stringify(global.__coverage__));
  });
}
