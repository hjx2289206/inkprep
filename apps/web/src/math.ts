import katex from 'katex'
import 'katex/dist/katex.min.css'
export const math=(expr:string)=>katex.renderToString(expr,{throwOnError:false,trust:false,strict:'ignore',maxSize:12,maxExpand:300,displayMode:true})
