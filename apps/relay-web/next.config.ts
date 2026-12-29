import type {NextConfig} from 'next';
const cfg:NextConfig={output:'standalone',async rewrites(){return[{source:'/v1/:path*',destination:(process.env.GO_RELAY_INTERNAL_URL||'http://127.0.0.1:8080')+'/v1/:path*'}]},async headers(){return[{source:'/:path*',headers:[{key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'"},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'}]}]}};
export default cfg;
