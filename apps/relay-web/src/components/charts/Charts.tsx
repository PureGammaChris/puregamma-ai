'use client';import {BarChart,Bar,XAxis,YAxis,ResponsiveContainer,LineChart,Line,CartesianGrid,Tooltip,Cell} from 'recharts';
const tip={contentStyle:{background:'#0F172A',border:'1px solid #1E293B',borderRadius:8,fontSize:12},labelStyle:{color:'#94A3B8'}};
export function SpeedChart(){const d=[{n:'p10',v:180},{n:'median',v:812},{n:'low-load',v:940},{n:'peak',v:1210}];
return <div style={{height:230}}><ResponsiveContainer><BarChart data={d} margin={{top:6,right:6,left:-14,bottom:0}}>
<CartesianGrid stroke='#1E293B' vertical={false}/><XAxis dataKey='n' tick={{fill:'#64748B',fontSize:12}} axisLine={{stroke:'#1E293B'}} tickLine={false}/>
<YAxis tick={{fill:'#64748B',fontSize:12}} axisLine={false} tickLine={false} unit=' tok/s'/><Tooltip {...tip} formatter={(v:any)=>[v+' tok/s','speed']}/>
<Bar dataKey='v' radius={[5,5,0,0]}>{d.map((x,i)=><Cell key={x.n} fill={i===1?'#10B981':'#06B6D4'} fillOpacity={i===0?.45:1}/>)}</Bar>
</BarChart></ResponsiveContainer></div>}
export function LatencyChart(){const d=[420,460,430,980,510,470,440,455].map((v,i)=>({i,v}));
return <div style={{height:170}}><ResponsiveContainer><LineChart data={d} margin={{top:6,right:6,left:-14,bottom:0}}>
<CartesianGrid stroke='#1E293B' vertical={false}/><XAxis dataKey='i' hide/>
<YAxis tick={{fill:'#64748B',fontSize:12}} axisLine={false} tickLine={false} unit=' ms'/><Tooltip {...tip} formatter={(v:any)=>[v+' ms','TTFT']}/>
<Line dataKey='v' stroke='#10B981' strokeWidth={2} dot={{r:3,fill:'#10B981'}}/></LineChart></ResponsiveContainer></div>}
