import pg from 'pg';
import amqp from 'amqplib';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
if(!process.env.DATABASE_URL || !process.env.AMQP_URL) throw new Error('DATABASE_URL and AMQP_URL required');
const connection=await amqp.connect(process.env.AMQP_URL);
const channel=await connection.createConfirmChannel();
await channel.assertQueue('payments.dead',{durable:true});
await channel.assertQueue('payments.events',{durable:true,arguments:{'x-dead-letter-exchange':'','x-dead-letter-routing-key':'payments.dead'}});
await channel.prefetch(8);
if(process.argv[2]==='consumer'){
 await channel.consume('payments.events',async msg=>{
  if(!msg)return;
  try{
   const event=JSON.parse(msg.content.toString());
   await pool.query('INSERT INTO processed_events(event_id,payment_id) VALUES($1,$2) ON CONFLICT(event_id) DO NOTHING',[event.id,event.payment_id]);
   channel.ack(msg);
  }catch(e){console.error('Event processing failed',e);channel.nack(msg,false,false);}
 });
}else{
 while(true){
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const {rows}=await client.query('SELECT * FROM outbox WHERE published_at IS NULL ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED');
   for(const event of rows){
    channel.sendToQueue('payments.events',Buffer.from(JSON.stringify(event)),{persistent:true,messageId:event.id,contentType:'application/json'});
    await channel.waitForConfirms();
    await client.query('UPDATE outbox SET published_at=now() WHERE id=$1',[event.id]);
   }
   await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');console.error('Publish failed',e);}
  finally{client.release();}
  await new Promise(resolve=>setTimeout(resolve,1000));
 }
}
