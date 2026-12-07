export async function resolve(specifier, context, nextResolve) {
 if(specifier==='./academy.js' && context.parentURL?.endsWith('/src/kids/engine.ts')) return nextResolve('./academy.ts',context);
 if(specifier==='./games.js' && context.parentURL?.endsWith('/src/kids/engine.ts')) return nextResolve('./games.ts',context);
 return nextResolve(specifier,context);
}
