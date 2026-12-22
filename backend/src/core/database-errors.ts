// During a rolling deployment only, old schemas can continue serving the old
// paths. Never swallow permission, connectivity or data-integrity errors.
export function missingSchema(error:unknown):boolean {
 return typeof error==='object'&&error!==null&&'code' in error&&['42703','42P01','42883','PGRST202','PGRST204','PGRST205'].includes(String(error.code));
}
