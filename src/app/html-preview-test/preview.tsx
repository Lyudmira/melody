'use client';
import { useState } from 'react';
import HtmlDocumentMessage from '@/components/HtmlPreview/HtmlDocumentMessage';
import HtmlPreview from '@/components/HtmlPreview/HtmlPreview';
import type { GenerationStatus } from '@/components/HtmlPreview/types';

const complete = '<!doctype html><html><head><style>body{font:16px sans-serif}.card{padding:16px;color:rgb(20,40,80)}</style></head><body><div class="card" id="card">Hello<input id="name" value="default"><canvas id="chart" width="20" height="20"></canvas><script>window.executionCount=(window.executionCount||0)+1;localStorage.setItem("ok","1")</script></div></body></html>';
export default function HtmlPreviewHarness(){ const [content,setContent]=useState('<!doctype html><html><head><style>body{font:16px sans-serif}.card{padding:16px}</style></head><body><div class="card" id="card">Hello<input id="name" value="default"><canvas id="chart" width="20" height="20"></canvas>'); const [status,setStatus]=useState<GenerationStatus>('streaming'); return <main style={{padding:20}}><section data-testid="source-stage"><HtmlDocumentMessage content="" preamble="这段铺垫语会先出现，为后续完整回答建立上下文与阅读预期。" status="preparing"/></section><button onClick={()=>setContent((value)=>value+'<p id="more">More</p>')}>Append</button><button onClick={()=>setContent((value)=>value+'<div id="tall" style="height:640px">Tall</div>')}>Grow</button><button onClick={()=>{setContent(complete);setStatus('completed')}}>Complete</button><HtmlPreview content={content} status={status}/></main>; }
