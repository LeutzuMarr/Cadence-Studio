// Some deployment transports cannot carry large blobs. Never accept a different model silently.
import { createHash } from 'node:crypto'
import { readFile,writeFile,mkdir } from 'node:fs/promises'
const filename='public/models/intent/onnx/model_quantized.onnx'
const expected='afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1'
let data=await readFile(filename).catch(()=>null)
const missing=!data
if(missing){
 const source='https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/onnx/model_quantized.onnx'
 const resp=await fetch(source,{signal:AbortSignal.timeout(90000)})
 if(!resp.ok)throw Error('Missing local model and failed to fetch MiniLM ('+resp.status+')')
 data=new Uint8Array(await resp.arrayBuffer())
}
if(createHash('sha256').update(data).digest('hex')!==expected)throw Error('MiniLM checksum mismatch.')
if(missing){await mkdir('public/models/intent/onnx',{recursive:true});await writeFile(filename,data)}
