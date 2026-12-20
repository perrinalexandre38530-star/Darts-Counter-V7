import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
registerHooks({resolve(specifier, context, next) {
  if (context.parentURL?.startsWith('file:') && /\.tsx?$/.test(context.parentURL) && /^\.{1,2}\//.test(specifier) && !/\.[^/]+$/.test(specifier)) {
    const url = new URL(specifier + '.ts', context.parentURL);
    if (existsSync(fileURLToPath(url))) return next(specifier + '.ts', context);
  }
  return next(specifier, context);
}});
