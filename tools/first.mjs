import {chromium} from 'playwright'
import {preview} from 'vite'
const server=await preview({preview:{port:0,host:'127.0.0.1'}})
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const p=await b.newPage({viewport:{width:1440,height:900}})
p.on('pageerror',e=>console.log(e.message))
p.on('console',e=>{if(e.type()==='error')console.log(e.text())})
const click=name=>p.getByRole('button',{name,exact:true}).click({timeout:60000})
try{
await p.goto(server.resolvedUrls.local[0])
console.log(await p.evaluate(()=>[typeof VideoEncoder,typeof AudioEncoder]))
await click('Try the demo')
await click('Export')
const get=async(name,file)=>{
const [dl]=await Promise.all([p.waitForEvent('download',{timeout:300000}),click(name)])
await dl.saveAs('../movie/'+file)
}
await get('Edit plan','first.json')
const timer=setInterval(async()=>console.log(await p.locator('[role=status]').allTextContents().catch(()=>[])),7000)
try{await get('Render video','first.webm')}finally{clearInterval(timer)}
}finally{await b.close();server.httpServer.close()}
