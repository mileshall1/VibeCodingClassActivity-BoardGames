const {createGameServer}=require('../server.cjs');
(async()=>{
  const app=createGameServer({redisUrl:process.env.TEST_REDIS_URL,prefix:process.env.TEST_REDIS_PREFIX,leaseDurationMs:Number(process.env.TEST_LEASE_DURATION_MS)||75000});
  await app.ready;
  app.server.listen(0,'127.0.0.1',()=>process.send({port:app.server.address().port}));
  process.on('message',async message=>{
    if(message==='stop'){await app.close();process.exit(0);}
  });
})().catch(error=>{console.error(error.message);process.exit(1);});
