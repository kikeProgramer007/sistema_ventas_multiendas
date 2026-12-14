import Database from 'better-sqlite3';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
const [origen,destino]=process.argv.slice(2);
if(!origen||!destino||existsSync(destino))throw new Error('Se necesita una ruta de respaldo nueva.');
const db=new Database(resolve(origen),{readonly:true,fileMustExist:true});
try{
 await db.backup(resolve(destino));
 const copia=new Database(resolve(destino),{readonly:true,fileMustExist:true});
 try{if(copia.pragma('integrity_check',{simple:true})!=='ok')throw new Error('El respaldo no superó la comprobación de integridad.')}finally{copia.close()}
}finally{db.close()}
