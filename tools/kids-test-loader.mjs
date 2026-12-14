export async function resolve(specifier, context, nextResolve) {
 if(context.parentURL?.endsWith('/src/kids/merge.ts') && ['./journal.js','./academy.js','./games.js'].includes(specifier)) return nextResolve(specifier.replace('.js','.ts'),context);
 if(specifier==='./journal.js' && context.parentURL?.endsWith('/src/kids/engine.ts')) return nextResolve('./journal.ts',context);
 if(context.parentURL?.endsWith('/src/kids/progression.ts') && ['./academy.js','./games.js'].includes(specifier)) return nextResolve(specifier.replace('.js','.ts'),context);
 if(specifier==='./academy.js' && context.parentURL?.endsWith('/src/kids/engine.ts')) return nextResolve('./academy.ts',context);
 if(specifier==='./games.js' && context.parentURL?.endsWith('/src/kids/engine.ts')) return nextResolve('./games.ts',context);
 return nextResolve(specifier,context);
}
