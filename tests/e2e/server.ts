import {resolve} from 'node:path'
import {app} from '../../apps/server/src/app'
import {connect} from '../../apps/server/src/db'
import {serve} from "../../apps/server/src/web"
const sql=connect('inkprep_e2e_test')
let time=Date.parse('2026-12-21T20:00:00+08:00')
const server=await app(sql,()=>time)
server.post('/clock',async req=>({time:time=Number(req.body)}))
await server.register(serve,{root:resolve('apps/web/dist')})
await server.listen({host:'127.0.0.1',port:3428})
