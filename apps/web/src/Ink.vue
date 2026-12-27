<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch} from 'vue'
import {Undo2,Redo2,PenLine,Highlighter,Eraser,Lasso,Hand,Trash2,Plus,Minus,GripHorizontal,Type,Sigma,ScanText,Move,Check,X,LocateFixed} from 'lucide-vue-next'
import {blank,type Paper,type Point,type Stroke,type Block} from '@inkprep/contracts'
import {uid,clone,useStudy} from './store'
import ModelAction from './ModelAction.vue'
import {math} from './math'
const props=defineProps<{paper:Paper;area?:'annotation'|'main'|'scratch';infinite?:boolean;fixed?:boolean;locked?:boolean;label:string;diagnostic?:boolean;related?:boolean}>()
const emit=defineEmits<{change:[paper:Paper];diagnose:[]}>()
const s=useStudy()
const paper=computed(()=>props.paper),tools=[PenLine,Highlighter,Eraser,Lasso,Hand],names=['笔','荧光笔','橡皮擦','圈选','移动']
const tool=ref(0),color=ref('#272525'),width=ref(2.8),onlyPen=ref(false)
const svg=ref<SVGSVGElement>(),frame=ref<HTMLElement>(),w=ref(720),h=ref(600)
const origin=ref<Point>([0,0]),zoom=ref(1),ratio=computed(()=>props.infinite?zoom.value:w.value/720)
const mobile=ref(matchMedia('(max-width: 600px)').matches)
const read=computed(()=>props.locked||props.infinite&&mobile.value)
const view=computed(()=>props.infinite?[...origin.value,w.value/ratio.value,h.value/ratio.value]:[0,0,720,shown.value.height])
const current=ref<Paper>(),shown=computed(()=>current.value||paper.value)
// 笔画结束后只读点列。撤销保留结构共享的快照，移动对象单独复制。
function snapshot():Paper{
 const p=paper.value
 return {...p,strokes:[...p.strokes],objects:p.objects.map(b=>({...b}))}
}
const history:Paper[]=[],future:Paper[]=[]
const past=ref(0),ahead=ref(0)
const setPaper=(p:Paper)=>{past.value=history.length;ahead.value=future.length;emit('change',p)}
function change(p:Paper){
 history.push(snapshot());if(history.length>35)history.shift()
 future.length=0;setPaper(p)
}
function undo(reverse=false){
 const prev=(reverse?future:history).pop()
 if(!prev)return
 ;(reverse?history:future).push(snapshot())
 prev.generation=Math.max(prev.generation,paper.value.generation)
 setPaper(prev)
}
const line=ref<Stroke>(),loop=ref<Point[]>([])
const selected=computed(()=>shown.value.strokes.filter(l=>shown.value.selection.includes(l.id)))
function inside([x,y]:Point,path:Point[]){
 let yes=false
 for(let i=0,j=path.length-1;i<path.length;j=i++){
 const [a,b]=path[i],[c,d]=path[j]
 if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes
 }
 return yes
}
const draw=(l:Stroke)=>'M'+l.points.join(' L')+' l0.01 0.01'
function at(e:PointerEvent):Point{
 const box=svg.value!.getBoundingClientRect()
 return [(e.clientX-box.left)/ratio.value+view.value[0],(e.clientY-box.top)/ratio.value+view.value[1]]
}
let pointer=-1,pan=false,last:Point=[0,0]
const touches=new Map<number,Point>()
const length=()=>{const [a,b]=[...touches.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
function down(e:PointerEvent){
 if(!props.infinite&&tool.value===4)return
 if(e.button!==0||e.pointerType==='touch'&&pointer!==-1&&line.value&&onlyPen.value)return
 if(e.pointerType==='pen')onlyPen.value=true
 if(e.pointerType==='touch'&&props.infinite){
 touches.set(e.pointerId,[e.clientX,e.clientY])
 svg.value!.setPointerCapture(e.pointerId)
 if(touches.size>1){line.value=undefined;current.value=undefined;pointer=-1;return}
 }
 if(pointer!==-1)return
 pan=props.infinite&&(tool.value===4||read.value||e.pointerType==='touch'&&onlyPen.value)
 if(!pan&&(read.value||e.pointerType==='touch'&&onlyPen.value))return
 svg.value!.setPointerCapture(e.pointerId)
 pointer=e.pointerId;last=[e.clientX,e.clientY]
 if(pan)return
 const p=at(e)
 current.value=snapshot()
 if(!props.infinite&&!props.fixed&&paper.value.auto&&tool.value<=1&&p[1]>paper.value.height-36)current.value.height+=300
 if(tool.value<=1)line.value={id:uid(),color:tool.value?'#efbd29':color.value,width:tool.value?16:width.value,points:[p]}
 if(tool.value===3)loop.value=[p]
 if(tool.value===2)move(e)
}
function move(e:PointerEvent){
 if(touches.size===2&&touches.has(e.pointerId)){
 const old=length();touches.set(e.pointerId,[e.clientX,e.clientY]);scale(length()/Math.max(1,old));return
 }
 if(e.pointerId!==pointer)return
 if(pan){
 origin.value=[origin.value[0]-(e.clientX-last[0])/ratio.value,origin.value[1]-(e.clientY-last[1])/ratio.value];last=[e.clientX,e.clientY];return
 }
 const draft=current.value!
 const events=e.getCoalescedEvents?.()||[]
 for(const sample of events.length?events:[e]){
 const p=at(sample)
 if(!props.infinite){
 p[0]=Math.min(720,Math.max(0,p[0]))
 if(!props.fixed&&draft.auto&&line.value&&p[1]>draft.height-36)draft.height+=300
 p[1]=Math.min(draft.height+(props.fixed?0:15),Math.max(0,p[1]))
 }
 if(line.value)line.value.points.push(p)
 else if(tool.value===3)loop.value.push(p)
 else if(tool.value===2)draft.strokes=draft.strokes.filter(l=>!l.points.some(pt=>Math.hypot(pt[0]-p[0],pt[1]-p[1])<14))
 }
}
function end(e:PointerEvent){
 touches.delete(e.pointerId)
 if(pointer!==e.pointerId)return
 pointer=-1
 if(pan)return
 const p=current.value!
 if(line.value){p.strokes.push(line.value);p.selection=[]}
 if(tool.value===3)p.selection=p.strokes.filter(l=>l.points.some(pt=>inside(pt,loop.value))).map(l=>l.id)
 if(tool.value===2)p.selection=p.selection.filter(id=>p.strokes.some(l=>l.id===id))
 current.value=undefined;line.value=undefined;loop.value=[]
 change(p)
}
function scale(factor:number){
 const [x,y,a,b]=view.value
 zoom.value=Math.min(5,Math.max(.15,zoom.value*factor))
 origin.value=[x+(a-w.value/zoom.value)/2,y+(b-h.value/zoom.value)/2]
}
let resizeY=0,startHeight=0
function resize(e:PointerEvent){
 if(!current.value||!(e.currentTarget as Element).hasPointerCapture(e.pointerId))return
 const p=current.value
 let min=200
 for(const l of p.strokes)for(const pt of l.points)min=Math.max(min,pt[1]+8)
 for(const b of p.objects)min=Math.max(min,b.y+80)
 p.height=Math.max(min,startHeight+(e.clientY-resizeY)/ratio.value)
}
function beginResize(e:PointerEvent){
 ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
 current.value=snapshot();resizeY=e.clientY;startHeight=current.value.height
}
function drop(){if(current.value){change(current.value);current.value=undefined}}
const editing=ref<Block>()
function add(kind:Block['kind'],value=''){
 const [x,y,a,b]=view.value
 editing.value={id:uid(),kind,x:x+a*.26,y:y+b*.42,source:[...shown.value.selection],value,revision:s.sheet!.revision}
}
function place(){
 const p=snapshot(),b=editing.value!
 b.value=b.value.trim()
 if(!b.value)return
 p.objects=p.objects.filter(x=>x.id!==b.id).concat(clone(b));editing.value=undefined;change(p)
}
let offset:Point=[0,0]
function drag(e:PointerEvent,b:Block){
 if(read.value)return
 ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
 current.value=snapshot()
 const p=at(e);offset=[p[0]-b.x,p[1]-b.y]
}
function shift(e:PointerEvent,b:Block){
 if(!(e.currentTarget as Element).hasPointerCapture(e.pointerId)||!current.value)return
 const [x,y]=at(e)
 const block=current.value.objects.find(a=>a.id===b.id)!
 block.x=props.infinite?x-offset[0]:Math.min(620,Math.max(0,x-offset[0]))
 block.y=props.infinite?y-offset[1]:Math.min(current.value.height-50,Math.max(0,y-offset[1]))
}
const observer=new ResizeObserver(()=>{w.value=frame.value!.clientWidth;h.value=frame.value!.clientHeight;mobile.value=matchMedia('(max-width: 600px)').matches})
onMounted(()=>observer.observe(frame.value!))
onUnmounted(()=>observer.disconnect())
const converting=ref(false)
watch(()=>paper.value.selection.join(),()=>converting.value=false)
</script>
<template>
<div class="ink" :class="{slack:!fixed&&!infinite&&!shown.auto}">
<div v-if="!read||infinite" class="tools">
<strong>{{label}}</strong>
<template v-if="!read">
<button aria-label="撤销" :disabled="!past" @click="undo()"><Undo2/></button><button aria-label="重做" :disabled="!ahead" @click="undo(true)"><Redo2/></button>
<i/><template v-for="(icon,i) in tools"><button  :aria-label="names[i]" :title="names[i]" :class="{on:tool===i}" @click="tool=i"><component :is="icon"/></button></template>
<i/>
<button v-for="c in ['#272525','#5955bd','#a47a48']" :aria-label="'墨色 '+c" @click="color=c;tool=0"><span class="dot" :class="{chosen:c===color}" :style="{background:c}"/></button>
<select v-model.number="width" aria-label="粗细"><option :value="1.6">细</option><option :value="2.8">中</option><option :value="5">粗</option></select>
<button aria-label="插入文字" @click="add('text')"><Type/></button><button aria-label="插入公式" @click="add('latex')"><Sigma/></button>
<button aria-label="清空" @click="change({...blank(paper.height),auto:paper.auto,generation:paper.generation+1})"><Trash2/></button>
<label><input type="checkbox" v-model="onlyPen">仅用笔</label>
</template>
<template v-if="infinite"><button aria-label="缩小" @click="scale(.8)"><Minus/></button>{{Math.round(zoom*100)}}%<button aria-label="放大" @click="scale(1.25)"><Plus/></button><button aria-label="回到原点" @click="zoom=1;origin=[0,0]"><LocateFixed/></button></template>
</div>
<div class="row wrap selectActions" v-if="!read&&selected.length"><span>已圈选 {{selected.length}} 笔</span><button v-if="!related&&!(s.sheet?.attempt?.mode==='review'&&!s.sheet.attempt.finished)" @click="converting=!converting"><ScanText/>转换</button><button v-if="diagnostic" @click="emit('diagnose')">检查这一步</button><button @click="change({...paper,selection:[]})">取消圈选</button></div>
<div class="row wrap" :class="{note:converting}" v-if="!related&&!read&&!(s.sheet?.attempt?.mode==='review'&&!s.sheet.attempt.finished)">
<ModelAction purpose="text" :area="area" :hidden="!converting" label="转换中英文" @result="add('text',$event)"/>
<ModelAction purpose="latex" :area="area" :hidden="!converting" label="转换公式" @result="add('latex',$event)"/>
<template v-if="converting"><span v-if="!s.overview?.ocr">识别暂未开启，可对照原稿录入。</span> <button @click="add('text')">录入文字</button> <button @click="add('latex')">录入 LaTeX</button></template>
</div>
<div v-if="editing" class="note">
<label>{{editing.kind==='latex'?'LaTeX 公式':'文字'}}<input v-model="editing.value" maxlength="2500" @keyup.enter="place"/></label>
<div v-if="editing.kind==='latex'" v-html="math(editing.value)"></div>
<button @click="place"><Check/>放到画布</button> <button @click="editing=undefined"><X/>取消</button>
<button v-if="paper.objects.some(b=>b.id===editing?.id)" @click="change({...paper,objects:paper.objects.filter(b=>b.id!==editing?.id)});editing=undefined">移除</button>
</div>
<div class="paper" ref="frame" :class="{infinite,fixed}" :style="{height:infinite?'max(440px, 68dvh)':shown.height*ratio+'px'}">
<slot :scale="ratio"/>
<svg class="surface" :aria-label="label" ref="svg" :viewBox="view.join(' ')" :style="{touchAction:infinite||!read&&!onlyPen&&tool!==4?'none':'pan-y'}" @pointerdown="down" @pointermove="move" @pointerup="end" @pointercancel="end">
<g fill="none" stroke-linejoin="round" stroke-linecap="round">
<path v-for="l in shown.strokes" :key="l.id" v-memo="[l,shown.selection.includes(l.id)]" :d="draw(l)" :stroke="shown.selection.includes(l.id)?'#7663ed':l.color" :stroke-opacity="l.width===16?.42:1" :stroke-width="l.width"/>
<path v-if="line" :d="draw(line)" :stroke="line.color" :stroke-width="line.width" :opacity="line.width===16?.42:1"/>
<polygon v-if="loop.length" :points="loop.join(' ')" stroke="#7067da" stroke-dasharray="6 4" stroke-width="2"/>
</g></svg>
<div class="block" v-for="b in shown.objects" :key="b.id" :style="{transform:'translate('+((b.x-view[0])*ratio)+'px,'+((b.y-view[1])*ratio)+'px) scale('+ratio+')'}" @pointerdown="drag($event,b)" @pointermove="shift($event,b)" @pointerup="drop" @pointercancel="drop" @dblclick="!read&&(editing=clone(b))">
<span v-if="b.kind==='text'">{{b.value}}</span><span v-else v-html="math(b.value)"></span>
<button v-if="!read" class="plain" aria-label="编辑内容" @pointerdown.stop @click="editing=clone(b)"><PenLine :size="14"/></button>
</div>
</div>
<div v-if="!infinite&&!fixed&&!read" class="extend"><button @click="change({...paper,height:paper.height+300})"><Plus/>增加空白</button>
<button class="grip" aria-label="拖动虚线" @pointerdown="beginResize" @pointermove="resize" @pointerup="drop" @pointercancel="drop"><GripHorizontal/></button>
<label><input type="checkbox" :checked="paper.auto" @change="change({...paper,auto:!paper.auto})">自动扩展</label></div>
</div>
</template>
