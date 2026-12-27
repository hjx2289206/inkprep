import {computed,ref,watch} from 'vue'
import {defineStore} from 'pinia'
import {set,del,entries} from 'idb-keyval'
import type {View,Action,Overview,Sheet} from '@inkprep/contracts'
export function clone<T>(x:T):T{return JSON.parse(JSON.stringify(x))}
export const uid=()=>crypto.randomUUID()
type Pending={op:string;action:Action;receipt?:string}
export const useStudy=defineStore('study',()=>{
const user=ref(''),guest=ref(''),overview=ref<Overview>(),sheet=ref<Sheet>(),page=ref('今日'),notice=ref(''),status=ref(''),busy=ref(false),offline=ref(false),auth=ref(''),publicDevice=ref(false),switching=ref(false)
const item=computed(()=>overview.value?.items.find(q=>q.id===sheet.value?.attempt?.item))
const neighbors=ref<Record<string,Sheet>>({})
const channel=new BroadcastChannel('inkprep.session')
let epoch=0,progress=''
const prefix=()=>location.origin+'/'+user.value+'/'
const tab=uid()
const queue=new Map<string,Pending>()
const pendingSubmit=ref('')
let timer=0,writing=Promise.resolve(),flight:Promise<boolean>|undefined
function reset(){
 epoch++;progress='';neighbors.value={};user.value='';guest.value='';overview.value=undefined;sheet.value=undefined;page.value='今日';notice.value='';status.value='';queue.clear();auth.value='登录';pendingSubmit.value='';switching.value=false;busy.value=false
}
async function api(path:string,body?:unknown,method=body?'POST':'GET'){
 const before=epoch
 const sample=guest.value&&(path==='study'||path.startsWith('today'))
 if(sample){
  body={progress,command:body,id:path.split('?id=')[1]}
  path='guest/study'
  method='POST'
 }
 const response=await fetch('/api/'+path,{method,keepalive:method==='DELETE',signal:AbortSignal.timeout(path==='model'?35000:10000),headers:{'x-inkprep':'1',...(user.value?{'x-user':user.value}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
 const data=await response.json()
 if(before!==epoch)throw Error('账号已切换')
 if(!response.ok){
 if(response.status===401&&path!=='sessions')reset()
 throw Object.assign(Error(data.error),{status:response.status})
 }
 if(sample&&data.progress)progress=data.progress
 offline.value=false
 return data
}
function error(e:any){
 if(e.status){notice.value=e.message;return}
 offline.value=true;notice.value='暂时无法连接，联网后再试'
}
function display(v:View,select=false){
 if(v.overview.user!==user.value)return
 overview.value=v.overview
 if(v.sheet&&neighbors.value[v.sheet.id])neighbors.value[v.sheet.id]=v.sheet
 if(v.sheet&&(select||sheet.value?.id===v.sheet.id)){
 if(select)neighbors.value={}
 sheet.value=v.sheet
 if(select){page.value=v.sheet.book?'笔记':'练习';window.scrollTo(0,0)}
 status.value=guest.value?'体验中':'已保存'
 }
 if(v.conflict){
 if(!v.sheet){
  sheet.value=undefined;neighbors.value={};page.value='进展'
  notice.value='本轮已变更，迟到的修改可从学习记录查看。'
 }else notice.value='另一台设备已更新。你的修改保存在「冲突副本」里。'
 }
}
function persist(key:string,value?:Pending){
 if(guest.value||publicDevice.value)return
 const current=epoch
 writing=writing.then(()=>value?set(key,value):del(key)).then(()=>{
 if(current===epoch&&offline.value&&value&&queue.has(key))status.value='草稿已暂存本机'
 }).catch(()=>{if(current===epoch){status.value='暂存失败，请保留此页';notice.value=status.value}})
}
function changed(){if(sheet.value)stage(sheet.value)}
function stage(x:Sheet){
 if(pendingSubmit.value)return
 const key=prefix()+tab+'/'+x.id
 const record:Pending={op:uid(),receipt:x.receipt,action:{type:'save',id:x.id,revision:x.revision,draft:clone(x.draft)}}
 queue.set(key,record);status.value='保存中…';persist(key,record)
 clearTimeout(timer);timer=window.setTimeout(()=>flush(),350)
}
async function sync(){
 if(!user.value)return false
 const before=epoch
 try{
 if(pendingSubmit.value){
 const r=guest.value?{done:false}:await api('status/'+pendingSubmit.value)
 sessionStorage.removeItem(prefix()+'submit')
 if(r.done)display(r.view,true)
 else notice.value='提交尚未收到，请核对后重新提交'
 pendingSubmit.value=''
 }
 for(const [key,record] of queue){
 const a=record.action
 const v:View=await api('study',record)
 if(before!==epoch)return false
 const latest=queue.get(key)
 if(latest&&latest!==record&&a.type==='save'&&latest.action.type==='save'&&!v.conflict){
 latest.action.revision=v.sheet!.revision
 persist(key,clone(latest))
 if(sheet.value?.id===a.id)sheet.value.revision=v.sheet!.revision
 if(neighbors.value[a.id])neighbors.value[a.id].revision=v.sheet!.revision
 return sync()
 }
 if(latest===record){queue.delete(key);persist(key);display(v);if(!queue.size)status.value=guest.value?'体验中':'已保存';if(v.conflict)return false}
 else return sync()
 }
 return true
 }catch(e:any){
 if(before!==epoch)return false
 error(e)
 if(e.status===403){for(const k of queue.keys())persist(k);queue.clear();sheet.value=undefined;page.value='今日'}
 if(offline.value&&queue.size){
 await writing
 if(!guest.value&&!publicDevice.value&&!status.value.includes('失败'))status.value='草稿已暂存本机'
 else if(!status.value.includes('失败'))status.value='尚未同步，请保留此页'
 }
 return false
 }
}
function flush(){
 if(!flight)flight=sync().finally(()=>{flight=undefined})
 return flight
}
async function run(action:Action,select=false){
 if(busy.value)return
 busy.value=true;notice.value=''
 try{
 if(!await flush())return
 const x=sheet.value
 if('revision' in action&&x?.id===action.id){
 action.revision=x.revision
 if('help' in action&&action.help!==x.attempt!.help){notice.value='练习已更新，请重新核对';return}
 }
 const op=uid()
 if(action.type==='submit'){
 pendingSubmit.value=op
 if(!guest.value)sessionStorage.setItem(prefix()+'submit',op)
 }
 const receipt='id' in action&&action.id===x?.id&&action.type!=='history'?x.receipt:undefined
 const result=await api('study',{op,action,receipt})
 if(pendingSubmit.value)sessionStorage.removeItem(prefix()+'submit')
 pendingSubmit.value=''
 display(result,select)
 return result as View
 }catch(e:any){if(e.status){pendingSubmit.value='';sessionStorage.removeItem(prefix()+'submit')};error(e)}
 finally{busy.value=false}
}
async function go(next:string){
 if(busy.value)return
 if(!await flush()&&queue.size){if(next==='我的')switching.value=true;return}
 neighbors.value={};sheet.value=undefined;page.value=next;notice.value='';window.scrollTo(0,0)
 try{display(await api('today'))}catch(e){error(e)}
}
async function open(id:string,mode:'practice'|'again'|'review'='practice'){
 return run({type:'open',item:id,mode},true)
}
async function history(id:string){
 const o=overview.value!
 const a=o.history.find(x=>x.id===id)
 if(!a)return
 if((o.due[a.item]||o.history.some(x=>x.item===a.item&&!x.finished&&!x.parked))&&!confirm('查看这份旧稿会影响本轮独立作答。待复测的题将从现在起再等 24 小时。继续查看？'))return
 return run({type:'history',id},true)
}
// 已经加载的原稿在断网时仍能回看。只在学生实际展开时排队，后台刷新不计。
async function reveal(){
 const x=sheet.value
 if(!x?.attempt?.finished||!x.receipt||busy.value)return false
 if(!offline.value){
  const view=await run({type:'history',id:x.id})
  if(view?.sheet?.id===x.id)return true
  if(!offline.value||sheet.value?.id!==x.id)return false
 }
 const op=uid(),key=prefix()+tab+'/seen/'+op
 const record:Pending={op,action:{type:'late',id:x.id,after:x.receipt}}
 queue.set(key,record);persist(key,record)
 status.value='查看记录待同步'
 return true
}
async function note(id:string){
 if(!await flush())return
 try{display(await api('today?id='+id),true)}catch(e){error(e)}
}
async function enter(id:string){
 reset();user.value=id;auth.value=''
 pendingSubmit.value=sessionStorage.getItem(prefix()+'submit')||''
 publicDevice.value=localStorage.getItem('public')==='true'
 for(const [k,v] of await entries<string,Pending>())if(k.startsWith(prefix()))queue.set(k,v)
 await flush()
 display(await api('today'))
}
async function login(email:string,password:string,register:boolean){
 try{
 const {user:id}=await api('sessions',{email,password,register,zone:Intl.DateTimeFormat().resolvedOptions().timeZone})
 localStorage.removeItem('signed-out')
 localStorage.setItem('public',String(publicDevice.value))
 channel.postMessage('change')
 await enter(id)
 }catch(e){error(e)}
}
async function demo(){
 try{
 const data=await api('guest',{})
 reset();progress=data.progress;guest.value=data.overview.user;user.value=guest.value;auth.value=''
 display(data)
 }catch(e){error(e)}
}
async function leave(choice=''){
 if(guest.value){reset();return}
 if(!choice&&!await flush()&&queue.size){switching.value=true;return}
 await writing
 if(choice==='keep'&&(publicDevice.value||status.value.includes('失败')))return
 if(choice==='drop'){
 if(!confirm('放弃此设备尚未同步的修改？'))return
 for(const key of queue.keys())await del(key)
 }
 if(!guest.value){localStorage.setItem('signed-out','1');channel.postMessage('change')}
 try{await api('sessions/current',undefined,'DELETE')}catch{}
 reset()
}
async function refresh(){
 if(!user.value||busy.value)return
 if(guest.value){await flush();return}
 try{
 if(localStorage.getItem('signed-out')||(await api('session')).user!==user.value){reset();return}
 if(!await flush())return
 const v:View=await api('today')
 const a=sheet.value?.attempt
 if(a&&v.overview.history.some(x=>x.item===a.item&&x.id!==a.id&&x.mode==='review'&&!x.finished)){sheet.value=undefined;page.value='复习'}
 display(v)
 if(sheet.value&&!sheet.value.attempt?.finished&&!queue.size){
 const id=sheet.value.id
 const fresh=await api('today?id='+id)
 if(!queue.size&&!busy.value&&sheet.value?.id===id&&(fresh.sheet.revision!==sheet.value.revision||fresh.sheet.attempt?.help!==sheet.value.attempt?.help))display(fresh)
 }
 }catch(e:any){if(e.status===409){sheet.value=undefined;page.value='进展'}else error(e)}
}
async function boot(){
 try{
 const id=!localStorage.getItem('signed-out')&&(await api('session')).user
 if(id)await enter(id);else auth.value='登录'
 }catch(e){auth.value='登录';error(e)}
}
channel.onmessage=()=>{if(!guest.value)reset()}
window.addEventListener('online',refresh)
window.addEventListener('offline',()=>offline.value=true)
window.addEventListener('pagehide',()=>{if(guest.value)reset()})
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
window.setInterval(()=>{if(!document.hidden&&!offline.value&&!queue.size)refresh()},15000)
watch(page,name=>document.title='InkPrep · '+name)
return {neighbors,stage,reveal,pendingSubmit,page,sheet,overview,auth,publicDevice,guest,notice,status,busy,offline,switching,item,boot,login,demo,leave,open,go,history,note,changed,run,refresh,api,flush,error}
})
