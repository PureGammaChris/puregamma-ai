export const Badge=({children,color='#10B981'}:any)=><span style={{color,border:`1px solid ${color}`}} className='px-2 py-0.5 rounded text-xs num'>{children}</span>;
export const Card=({children}:any)=><div className='card'>{children}</div>;
export const Code=({children}:any)=><pre className='num bg-black/40 border border-line rounded p-3 overflow-auto text-xs'>{children}</pre>;
