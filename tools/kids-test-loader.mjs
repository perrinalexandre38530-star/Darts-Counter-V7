export async function resolve(specifier, context, nextResolve) {
 if(specifier==='./games.js' && context.parentURL?.endsWith('/src/kids/engine.ts')) return nextResolve('./games.ts',context);
 return nextResolve(specifier,context);
}
