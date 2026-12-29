import './globals.css';import {TopNav,Footer} from '@/components/layout/Chrome';
export const metadata={title:'PureGamma Relay — LLM API',description:'OpenAI / Anthropic compatible LLM relay. Zero prompt retention, zero platform fee.'};
export default function Layout({children}:any){return <html lang='zh-CN'><body><TopNav/><main className='wrap' style={{paddingTop:32,minHeight:'70vh'}}>{children}</main><Footer/></body></html>}
