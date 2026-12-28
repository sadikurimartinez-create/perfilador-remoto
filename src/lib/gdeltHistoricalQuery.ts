import {compileGdeltNativeQuery} from './gdeltNativeQuery';
import type {GdeltStudyWindow} from './gdeltStudyWindow';

export type GdeltHistoricalKind='NGRAMS'|'GKG';
export type BqParameter={name:string;parameterType:{type:string;arrayType?:{type:string}};parameterValue:{value?:string;arrayValues?:Array<{value:string}>}};
export type GdeltSql={query:string;queryParameters:BqParameter[];table:string;stage:'DICTIONARY'|'QUERY'};
const scalar=(name:string,type:string,value:string):BqParameter=>({name,parameterType:{type},parameterValue:{value}});
const array=(name:string,values:string[]):BqParameter=>({name,parameterType:{type:'ARRAY',arrayType:{type:'STRING'}},parameterValue:{arrayValues:values.map(value=>({value}))}});
// Same Unicode normalization/token boundaries as compileGdeltNativeQuery. Input
// values are named parameters; identifiers and SQL expressions are static only.
const normal=(expression:string)=>`TRIM(REGEXP_REPLACE(REGEXP_REPLACE(NORMALIZE_AND_CASEFOLD(COALESCE(${expression},''),NFKD),r'\u005cp{M}',''),r'[^\u005cp{L}\u005cp{N}]+',' '))`;

export function gdeltHistoricalSql(kind:GdeltHistoricalKind,query:string,location:string,window:Pick<GdeltStudyWindow,'from'|'to'|'endExclusive'>,grams?:string[]):GdeltSql {
  if(!window.endExclusive||!Number.isFinite(Date.parse(window.from))||!Number.isFinite(Date.parse(window.to))||Date.parse(window.from)>=Date.parse(window.to))throw Error('GDELT_HISTORY_WINDOW_INVALID');
  const scope=compileGdeltNativeQuery(query,location),base=[scalar('from','TIMESTAMP',window.from),scalar('to','TIMESTAMP',window.to)];
  const table=kind==='NGRAMS'?'gdelt-bq.gdeltv2.webngrams':'gdelt-bq.gdeltv2.gkg_partitioned';
  if(kind==='NGRAMS'&&!grams){
    // One seed per phrase finds its native contexts without assuming that all
    // thematic words occur next to the municipality name. Boolean hits are
    // joined by document/date, never by stitching text across contexts.
    const seeds=[...new Set(scope.terms.map(t=>t.split(' ').sort((a,b)=>b.length-a.length||(a<b?-1:a>b?1:0))[0]))].sort();
    return {table,stage:'DICTIONARY',queryParameters:[...base,array('seeds',seeds)],
      query:`SELECT DISTINCT ngram FROM \`${table}\` WHERE date>=@from AND date<@to AND ${normal('ngram')} IN UNNEST(@seeds) ORDER BY ngram`};
  }
  if(grams&&(!grams.length||grams.length>5000||grams.some(s=>typeof s!=='string'||s.length>1000)))throw Error('GDELT_HISTORY_DICTIONARY_INVALID');
  const parameters=[...base,...scope.terms.map((t,i)=>scalar('t'+i,'STRING',t))];
  const termIndex=(t:string)=>scope.terms.indexOf(t),hit=(i:number)=>kind==='NGRAMS'
    ?`STRPOS(CONCAT(' ',normalized,' '),CONCAT(' ',@t${i},' '))>0`
    :`EXISTS(SELECT 1 FROM UNNEST(normalized) field WHERE STRPOS(CONCAT(' ',field,' '),CONCAT(' ',@t${i},' '))>0)`;
  const predicate=scope.sql(t=>`h${termIndex(t)}`);
  const matchingTerms=`TO_JSON_STRING(ARRAY(SELECT term FROM UNNEST([${scope.terms.map((_,i)=>`IF(h${i},@t${i},NULL)`).join(',')}]) term WHERE term IS NOT NULL)) AS matchingTerms`;
  if(kind==='NGRAMS'){
    parameters.push(array('grams',grams!));
    return {table,stage:'QUERY',queryParameters:parameters,query:`WITH contexts AS (
      SELECT url,date,${normal("CONCAT(COALESCE(pre,''),' ',ngram,' ',COALESCE(post,''))")} AS normalized
      FROM \`${table}\` WHERE date>=@from AND date<@to AND ngram IN UNNEST(@grams)
    ), hits AS (
      SELECT url,date,COUNT(*) AS contextCount,${scope.terms.map((_,i)=>`LOGICAL_OR(${hit(i)}) AS h${i}`).join(',')}
      FROM contexts GROUP BY url,date
    ) SELECT url,FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%E3SZ',date,'UTC') AS indexedAt,contextCount,${matchingTerms}
      FROM hits WHERE ${predicate} ORDER BY date,url`};
  }
  return {table,stage:'QUERY',queryParameters:parameters,query:`WITH metadata AS (
    SELECT GKGRECORDID,DATE,SourceCommonName,DocumentIdentifier,V2Locations,Themes,Organizations,AllNames,
      [${['DocumentIdentifier','Themes','Organizations','AllNames','V2Locations'].map(normal).join(',')}] AS normalized
    FROM \`${table}\`
    WHERE _PARTITIONTIME>=TIMESTAMP_TRUNC(@from,DAY)
      AND _PARTITIONTIME<TIMESTAMP_ADD(TIMESTAMP_TRUNC(TIMESTAMP_SUB(@to,INTERVAL 1 MICROSECOND),DAY),INTERVAL 1 DAY)
      AND DATE>=CAST(FORMAT_TIMESTAMP('%Y%m%d%H%M%S',@from,'UTC') AS INT64)
      AND DATE<CAST(FORMAT_TIMESTAMP('%Y%m%d%H%M%S',@to,'UTC') AS INT64)
      AND SourceCollectionIdentifier=1
    ), hits AS (SELECT *,${scope.terms.map((_,i)=>`${hit(i)} AS h${i}`).join(',')} FROM metadata)
    SELECT DocumentIdentifier AS url,FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%E3SZ',SAFE.PARSE_TIMESTAMP('%Y%m%d%H%M%S',CAST(DATE AS STRING)),'UTC') AS indexedAt,
      TO_JSON_STRING(STRUCT(GKGRECORDID,DATE,SourceCommonName,V2Locations,Themes,Organizations,AllNames)) AS nativeJson,${matchingTerms}
    FROM hits WHERE ${predicate} ORDER BY DATE,GKGRECORDID`};
}
