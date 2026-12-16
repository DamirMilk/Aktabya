// Scene files import each other without a file extension, as Vite allows. This lets plain node follow them.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (/^\.{1,2}\//.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
