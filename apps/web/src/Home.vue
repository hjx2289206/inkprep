<script setup lang="ts">
import {computed,ref} from 'vue'
import {Clock,ArrowRight,BookOpen,RotateCcw,Plus,Check,NotebookPen,Sparkles,ChevronRight} from 'lucide-vue-next'
import {useStudy} from './store'
const s=useStudy(),o=computed(()=>s.overview!),picker=ref(false),goal=ref(''),book=ref(''),title=ref(''),filter=ref('全部')
const item=(id:string)=>o.value.items.find(x=>x.id===id)!
const records=(id:string)=>o.value.history.filter(x=>x.item===id)
const done=(id:string)=>records(id).some(x=>x.finished)
const focus=computed(()=>{const last=o.value.last;return !records(last).at(-1)?.finished?last:o.value.items.find(x=>!done(x.id))?.id??last})
const due=computed(()=>Object.keys(o.value.due).sort((a,b)=>o.value.due[a]-o.value.due[b]))
const ready=computed(()=>due.value.filter(id=>o.value.due[id]<=o.value.now))
const fmt=(t:number)=>new Date(t).toLocaleString('zh-CN',{timeZone:o.value.zone,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const index=(id:string)=>o.value.items.findIndex(x=>x.id===id)+1
const label=(id:string)=>item(id).chapter+' · 第 '+index(id)+' 题'
const courses=computed(()=>[...new Set(o.value.items.map(i=>i.course))])
const lessons=(course:string)=>o.value.items.filter(x=>x.course===course)
const active=(id:string)=>records(id).some(a=>a.mode==='review'&&!a.finished)
function tags(id:string){
 const r=records(id)
 return [...(o.value.flags[id]||[]),...r.some(a=>a.correct===false)?['答错']:[],...r.some(a=>a.assisted)?['受助']:[],...r.some(a=>a.skipped)?['不会做']:[]]
}
function showHistory(id:string){
 const r=o.value.history.find(x=>x.id===id)!
 if(active(r.item)){s.open(r.item,'review');return}
 if((o.value.due[r.item]||records(r.item).some(a=>!a.finished))&&!confirm('查看旧稿会影响本轮独立作答，待复测的题将从现在起再等 24 小时。继续查看？'))return
 s.history(id)
}
async function newPage(){await s.run({type:'page',book:book.value,title:title.value},true)}
const grid=Array.from({length:31},(_,i)=>Array.from({length:65},(_,j)=>{
 const x=(j-32)/8,y=(i-15)/4
 return [220+35*x+19*y,138+10*y-90*Math.cos(Math.hypot(x,y)*1.6)/(1+0.24*(x*x+y*y))]
}))
</script>
<template>
<template v-if="s.page==='今日'">
<div class="heading"><h1>今日</h1><span>{{new Date(o.now).toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short',timeZone:o.zone})}}</span>
<label class="right row"><Clock/>可用时间<select aria-label="可用时间" :value="o.minutes" @change="s.run({type:'minutes',value:+($event.target as HTMLSelectElement).value})"><option v-for="m in [15,30,60,120,0]" :value="m">{{m?m+' 分钟':'休息'}}</option></select></label></div>
<div class="dashboard">
<section class="card hero">
<svg viewBox="0 0 435 255" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".85"><polyline v-for="line in grid" :points="line.join(' ')"/><polyline v-for="(_,i) in grid[0]" :points="grid.map(l=>l[i]).join(' ')"/></g></svg>
<div class="row"><BookOpen/>{{item(focus).course}} · 专题练习</div>
<h2>{{item(focus).chapter}}</h2><p>第 {{index(focus)}} 题　·　约 5 分钟</p>
<button class="primary" @click="s.open(focus)">{{records(focus).length?'继续练习':'开始练习'}} <ArrowRight/></button>
</section>
<section class="card review"><h3><RotateCcw/>今日复习</h3>
<h2>{{ready.length?ready.length+' 题待复测':due.length?'下一次复测':'暂无到期复测'}}</h2>
<p>{{ready.length?'从空白稿纸开始，独立完成一次。':due.length?label(due[0])+'　'+fmt(o.due[due[0]]):'答错或用过提示的题，会在这里等你。'}}</p>
<button v-if="ready.length" @click="s.open(ready[0],'review')">开始复测 <ArrowRight/></button><button v-else @click="s.go('复习')">查看复习 <ArrowRight/></button></section>
<section class="card plan">
<div class="row"><h3>我的安排</h3><small>已完成 {{o.plan.filter(done).length}} / {{o.plan.length}}</small><button class="right" @click="picker=!picker"><Plus/>添加任务</button></div>
<template v-if="picker"><button v-for="q in o.items" class="line" @click="s.run({type:'plan',item:q.id})">{{label(q.id)}} <span class="right">{{o.plan.includes(q.id)?'移出':'加入今日'}}</span></button></template>
<template v-else><p v-if="!o.plan.length">今天还没有安排。选几道题，按自己的节奏练。</p>
<button class="line" v-for="id in o.plan" @click="s.open(id)"><span class="tick" :class="{filled:done(id)}"><Check v-if="done(id)"/></span>{{label(id)}}<small class="right">5 分钟</small></button></template>
</section>
<section class="card"><h3><NotebookPen/>最近笔记</h3><p v-if="s.guest">登录后可保存笔记，换设备接着写。</p><p v-else-if="!o.pages.length">把常用公式和推导记在一起。</p>
<button v-for="p in o.pages.slice(-2)" class="line" @click="s.note(p.id)">{{p.title}}<ChevronRight class="right"/></button>
<button v-if="s.guest" @click="s.auth='登录'">登录</button><button v-else @click="s.go('资料库')">打开笔记本 <ArrowRight/></button></section>
</div></template>
<template v-else><h1>{{s.page}}</h1>
<template v-if="s.page==='课程'">
<div class="row"><button @click="s.go('资料库')">资料库与笔记</button><button @click="s.go('我的')">学习目标</button></div>
<section class="card" v-for="course in courses">
<h2>{{course}}</h2><h3>第一章　{{lessons(course)[0].chapter}} <small>已完成 {{lessons(course).filter(q=>done(q.id)).length}} / {{lessons(course).length}}</small></h3>
<button v-for="q in lessons(course)" class="line" @click="s.open(q.id)">第 {{index(q.id)}} 题　{{q.title}}<small class="right">{{active(q.id)?'继续复测':done(q.id)?'重新练习':records(q.id).length?'继续':'开始'}}</small><ChevronRight/></button>
</section></template>
<template v-if="s.page==='我的'">
<section class="card"><h3>{{o.email||'游客体验'}}</h3><p>{{s.guest?'刷新或关闭后清除体验记录':'默认学习空间 · '+o.zone}}</p>
<div class="row wrap"><button v-if="s.guest" @click="s.auth='登录'">登录或注册</button><button @click="s.go('进展')">学习进展</button><button @click="s.leave()">{{s.guest?'结束体验':'退出登录'}}</button></div></section>
<section v-if="!s.guest" class="card"><h3>学习目标</h3><p v-for="g in o.goals">{{g}}</p><form class="row" @submit.prevent="s.run({type:'goal',name:goal});goal=''"><input required maxlength="60" placeholder="例如，考研数学二" v-model="goal"><button>添加目标</button></form></section>
</template>
<template v-if="s.page==='资料库'">
<section v-if="s.guest" class="card">登录后可创建笔记本。 <button @click="s.auth='登录'">登录</button></section>
<template v-else><section class="card"><h3>新建笔记页</h3><form class="row wrap" @submit.prevent="newPage"><input v-model.trim="book" placeholder="选择或填写笔记本名称" required list="books" maxlength="60"><datalist id="books"><option v-for="b in new Set(o.pages.map(x=>x.book))">{{b}}</option></datalist><input v-model.trim="title" placeholder="页标题" maxlength="60" required><button class="primary"><Plus/>新建画布</button></form></section>
<section class="card" v-for="b in new Set(o.pages.map(x=>x.book))"><h3><NotebookPen/>{{b}}</h3><button class="line" v-for="p in o.pages.filter(p=>p.book===b)" @click="s.note(p.id)">{{p.title}}<ChevronRight class="right"/></button></section></template></template>
<template v-if="s.page==='复习'">
<section class="card"><h3>独立复测</h3><p v-if="!due.length">暂无待复测的题。</p>
<div class="line" v-for="id in due"><div>{{label(id)}}<small>{{tags(id).join(' · ')}}　{{fmt(o.due[id])}}</small></div>
<button class="right" v-if="ready.includes(id)||active(id)" @click="s.open(id,'review')">{{active(id)?'继续复测':'开始复测'}}</button><button class="right" v-else @click="s.open(id,'again')">提前再练</button></div></section>
<section class="card"><h3>错题本</h3>
<div class="row wrap"><button v-for="f in ['全部','答错','受助','不会做','不熟','蒙对了','收藏']" :class="{selected:f===filter}" @click="filter=f">{{f}}</button></div>
<button v-for="q in o.items.filter(q=>filter==='全部'?tags(q.id).length:tags(q.id).includes(filter))" class="line" @click="s.open(q.id)">{{label(q.id)}}<small class="right">{{tags(q.id).join(' · ')}}</small></button>
<button class="line" @click="s.go('进展')">查看学习记录<ChevronRight class="right"/></button></section></template>
<section class="card" v-if="s.page==='进展'">
<h3>学习记录</h3><p>已练 {{o.items.filter(q=>done(q.id)).length}} 题　·　待复测 {{due.length}} 题</p>
<button class="line" v-for="a in [...o.history].reverse()" @click="a.finished?showHistory(a.id):s.open(a.item,a.mode)">
<div>{{label(a.item)}}<small>{{a.round===1?'首次练习':a.mode==='review'?'独立复测':'再练'}}　{{a.finished?fmt(a.finished):'进行中'}}</small></div>
<span class="right">{{active(a.item)?'继续复测':!a.finished?'继续':a.skipped?'不会做':a.correct===null?(a.mode==='review'&&!a.uncertain?'已完成复练':'已交卷'):a.correct?'答对':'答错'}}<small>{{a.uncertain?'独立性待核实':a.assisted?'获得帮助':a.checked?'核对过步骤':''}}</small></span><ChevronRight/></button>
</section>
<section v-if="s.page==='AI 导师'" class="card"><h3 class="purple"><Sparkles/>题旁辅导</h3><p>{{o.provider&&o.ai?'交卷后，在题旁提问。':'文字导师暂未开启。练习时可先看老师写好的提示。'}}</p>
<button @click="s.open(focus)">去练习</button> <button v-if="!s.guest" @click="s.run({type:'ai',enabled:!o.ai})">{{o.ai?'关闭 AI':'启用 AI'}}</button></section>
</template></template>
