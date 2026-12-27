<script setup lang="ts">
import {ref,computed,watch} from 'vue'
import {ArrowLeft,Check,Bookmark,Sparkles,X,ChevronLeft,ChevronRight,Maximize,Minimize} from 'lucide-vue-next'
import Following from './Following.vue'
import Ink from './Ink.vue'
import {math} from './math'
import ModelAction from './ModelAction.vue'
import {useStudy} from './store'
import type {Paper} from '@inkprep/contracts'
const s=useStudy(),o=computed(()=>s.overview!),x=computed(()=>s.sheet!),a=computed(()=>x.value.attempt),q=computed(()=>s.item)
const continuous=ref(localStorage.getItem('continuous')==='true')
watch(continuous,value=>localStorage.setItem('continuous',String(value)))
const panel=ref(false),full=ref(false),layer=ref<'main'|'scratch'>('main'),annotate=ref(false)
const copy=ref(-1),frozen=ref(false)
const draft=computed(()=>frozen.value?x.value.snapshot!:copy.value>=0?x.value.copies[copy.value]:x.value.draft)
const readonly=computed(()=>frozen.value||copy.value>=0)
const review=computed(()=>a.value?.mode==='review'&&!a.value.finished)
const list=computed(()=>o.value.items.filter(i=>i.course===q.value?.course))
const idx=computed(()=>list.value.findIndex(i=>i.id===q.value?.id))
const flags=computed(()=>o.value.flags[q.value?.id||'']||[])
const diagnose=ref(false),transcript=ref(''),ask=ref(''),reply=ref('')
const result=computed(()=>a.value?.skipped?'已记录不会做':a.value?.correct===null?(a.value.mode==='review'&&!a.value.uncertain?'已完成复练':'已交卷'):a.value?.correct?'答对了':'再想一想')
function update(area:'main'|'scratch'|'annotation',paper:Paper){x.value.draft[area]=paper;s.changed()}
function coordinates(){return {id:x.value.id,revision:x.value.revision,help:a.value!.help}}
async function submit(skip=false){
 const v=await s.run({type:'submit',...coordinates(),draft:x.value.draft,skip})
 if(v?.sheet?.attempt?.finished)panel.value=true
}
async function check(detail:boolean){
 const v=await s.run({type:'feedback',...coordinates(),detail,confirmed:true,source:x.value.draft.main.selection,transcript:transcript.value})
 if(v){diagnose.value=false;panel.value=true}
}
async function opinion(){
 const current=x.value
 const v=await s.api('today?id='+current.id)
 if(s.sheet===current){s.sheet=v.sheet;diagnose.value=false}
}
watch(()=>s.sheet?.draft.main.selection.join(),()=>{diagnose.value=false;transcript.value=''})
async function resume(){
 if(!confirm('保留当前草稿，转为练习后另行复测。查看旧稿会重新计时。'))return
 await s.run({type:'resume',id:x.value.id})
}
</script>
<template>
<section class="work" :class="{full}">
<div class="crumb row"><button class="plain" aria-label="返回" @click="s.go(x.book?'资料库':'今日')"><ArrowLeft/></button>
<span v-if="q">{{q.course}}　/　{{q.chapter}}　/　{{review?'独立复测':'专题练习'}}</span><span v-else>{{x.book}}　/　{{x.title}}</span>
<small class="right row"><Check v-if="s.status==='已保存'"/>{{s.status}}</small><button class="plain sequence" v-if="q&&!review&&idx+1<list.length" :aria-pressed="continuous" @click="continuous=!continuous">{{continuous?'单题书写':'连续书写'}}</button><button class="plain" aria-label="专注视图" @click="full=!full"><Minimize v-if="full"/><Maximize v-else/></button></div>
<div class="copies row wrap" v-if="x.copies.length||x.snapshot">
<button :class="{selected:!readonly}" @click="frozen=false;copy=-1">{{x.snapshot?'订正稿':'当前稿'}}</button>
<button v-if="x.snapshot" :class="{selected:frozen}" @click="copy=-1;frozen=true">交卷原稿</button>
<button v-for="(_,i) in x.copies" :class="{selected:copy===i}" @click="frozen=false;copy=i">冲突副本 {{i+1}}</button>
</div>
<div v-if="s.pendingSubmit" class="note">正在核实交卷结果 <button @click="s.refresh">查询结果</button></div>
<div v-if="q&&a" class="split" :class="{aside:panel}">
<div class="stack"><article :inert="!!s.pendingSubmit||s.busy">
<div class="row wrap questionRow"><small>第 {{idx+1}} 题　/　共 {{list.length}} 题</small>
<small v-if="a.assisted">已获帮助</small><small v-else-if="a.checked">核对过步骤</small>
<button class="plain right" aria-label="收藏" @click="s.run({type:'flag',item:q.id,flag:'收藏'})"><Bookmark :fill="flags.includes('收藏')?'currentColor':'none'"/></button>
<button class="plain" @click="annotate=!annotate">{{annotate?'收起工具':'题面批注'}}</button>
<button v-if="!panel" class="purple" @click="panel=true"><Sparkles/>辅导</button></div>
<Ink area="annotation" :paper="draft.annotation" fixed :locked="!annotate||readonly" label="题面" @change="update('annotation',$event)" v-slot="{scale}">
<div class="prompt" :style="{transform:'scale('+scale+')'}"><h2>{{q.title}}</h2><div v-html="math(q.formula)"/></div></Ink>
<div v-if="q.kind==='choice'" class="row wrap answers"><button v-for="(option,i) in q.options" :disabled="!!a.finished||readonly" :class="{selected:draft.answer==='ABCD'[i]}" @click="draft.answer='ABCD'[i];s.changed()">{{'ABCD'[i]}}　{{option}}</button></div>
<div v-if="q.kind==='written'" class="row wrap answers"><button @click="layer='main'" :class="{selected:layer==='main'}">作答区</button><button @click="layer='scratch'" :class="{selected:layer==='scratch'}">草稿区</button><small>交卷只提交作答区</small></div>
<Ink :area="layer" :key="layer+copy+frozen" :paper="draft[layer]" :label="q.kind==='written'&&layer==='main'?'解答':'草稿纸'" :diagnostic="q.kind==='written'&&layer==='main'&&!review" :locked="readonly" @change="update(layer,$event)" @diagnose="diagnose=true;panel=true"/>
<div class="submit row wrap">
<button class="plain" :disabled="!idx" @click="s.open(list[idx-1].id)"><ChevronLeft/>上一题</button>
<template v-if="!a.finished&&!readonly">
<label v-if="q.kind!=='choice'" class="flex"><input :placeholder="q.kind==='written'?'也可输入解答':q.kind==='integer'?'填写整数':'填写整数或分数'" v-model="draft.answer" @input="s.changed" @keyup.enter="submit()"/></label>
<button class="primary" :disabled="s.offline||s.busy" @click="submit()">提交本题</button>
</template>
<template v-else><strong>{{draft.answer}}</strong><button v-if="a.finished" @click="panel=true">{{result}} · 看解析</button></template>
<button v-if="idx+1<list.length" class="plain" @click="s.open(list[idx+1].id)">下一题<ChevronRight/></button>
</div>
<div v-if="!readonly" class="row wrap minor"><button v-if="!a.finished&&!review" class="plain" @click="submit(true)">不会做，看解析</button>
<button v-if="review" @click="resume">转为普通练习</button>
<button class="plain right" :class="{selected:flags.includes('不熟')}" @click="s.run({type:'flag',item:q.id,flag:'不熟'})">标记不熟</button>
<button v-if="a.finished" @click="s.open(q.id,'again')">重新练习</button></div>
</article>
<Following v-if="continuous&&!review&&!readonly" v-for="(other,i) in list.slice(idx+1)" :key="other.id" :item="other" :number="idx+i+2"/>
</div>
<aside v-show="panel">
<div class="row"><h3><Sparkles class="purple"/>学习辅导</h3><button class="plain right" aria-label="关闭辅导" @click="panel=false"><X/></button></div>
<template v-if="review"><p>本轮独立完成，交卷后可回看旧稿。</p><button @click="panel=false">继续复测</button> <button @click="resume">转为普通练习</button></template>
<template v-else>
<template v-if="a.finished"><h2>{{result}}</h2><p v-if="a.assisted">这次用过帮助，隔天再独立试一次。</p>
<p v-else-if="a.correct===false||a.skipped">已加入复习，隔天再试一次。</p>
<p v-if="a.uncertain">独立性待核实，复测已保留。</p>
<h3>参考解法</h3><p>{{x.solution}}</p>
<button v-if="q.kind==='written'" @click="s.run({type:'mistake',id:x.id})">这一步做错了，加入复习</button>
<button v-if="o.due[q.id]" @click="s.go('复习')">查看复习时间</button>
</template>
<div v-if="q.kind==='written'" :class="{note:diagnose}"><template v-if="diagnose"><h3>核对这一步</h3><p>请对照圈选的笔迹，核对这一步的算式。</p></template><ModelAction :hidden="!diagnose" v-if="!a.finished" purpose="transcribe" label="识别这一步" @result="transcript=$event"/><template v-if="diagnose"><textarea v-model="transcript" maxlength="500" placeholder="输入推导步骤"/>
<small>核对后会留下记录。查看具体纠错会计为受助。</small>
</template><ModelAction :hidden="!diagnose" v-if="!a.finished" purpose="diagnose" label="确认并请 AI 核对" :text="transcript" @result="opinion"/><template v-if="diagnose"><small>按题目规则检查</small><button :disabled="!transcript.trim()" @click="check(false)">确认并核对正误</button><button :disabled="!transcript.trim()" @click="check(true)">确认并查看纠错</button></template></div>
<div class="note" v-for="f in [...a.feedback].reverse()"><small>{{f.stage}} · {{f.origin==='model'?'AI 核对意见':'步骤核对'}}</small><p>{{f.transcript}}</p>{{f.message}}<button v-if="f.kind==='help'" @click="s.open('variant.v1')">补练一道</button></div>
<small v-if="a.hints.length">老师提示</small>
<p v-for="(hint,i) in a.hints"><b class="purple">提示 {{i+1}}</b><br>{{hint}}</p>
<template v-if="!a.finished"><p v-if="!a.hints.length">看提示后，这次不计为独立完成。</p>
<div class="row wrap"><button class="primary" :disabled="s.offline||s.busy" @click="s.run({type:'hint',...coordinates()})">{{a.hints.length?'再提示一步':'看提示'}}</button><button @click="panel=false">我自己试试</button></div>
<p v-if="q.kind==='written'">在作答区圈选笔迹，可检查这一步。</p></template>
<template v-if="a.finished&&o.ai&&o.provider&&panel"><h3>AI 导师</h3><p>{{reply}}</p><textarea maxlength="160" v-model="ask" placeholder="继续问这一步…"/><ModelAction purpose="tutor" label="提问" :text="ask" @result="reply=$event"/></template>
<small class="foot" v-else-if="!o.provider||!o.ai">AI 导师暂未开启</small>
</template></aside>
</div>
<div v-else class="notepad"><Ink infinite label="画布" :key="copy" :paper="draft.main" :locked="readonly" @change="update('main',$event)"/></div>
</section></template>
