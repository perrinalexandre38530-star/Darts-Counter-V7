"""Exercise the actual standings query against the project D1 schema using SQLite."""
import pathlib, re, sqlite3
root=pathlib.Path(__file__).resolve().parents[1]
source=(root/'functions/api/challenge/leaderboard/[[path]].ts').read_text()
# The P7 template contains a nested interpolation for legacy tie-breaks.
# This fixture exercises non-legacy standings, so the conditional SQL is empty.
base=re.search(r'^      const base = `(WITH candidates AS .*?)`;\s*$',source,re.M).group(1)
base=re.sub(r"\$\{family\?`[^`]+`:''\}",'',base)
assert '${family' not in base
queries=re.findall(r'db\.prepare\(`\$\{base\} ([^`]+)`\)',source)
assert len(queries)==3
conn=sqlite3.connect(':memory:'); conn.row_factory=sqlite3.Row
conn.executescript((root/'cloudflare/challenge-leaderboard-d1.sql').read_text())
for i in range(24):
 conn.execute('INSERT INTO challenge_best_scores(objective_key,scope_key,user_id,display_name,country_code,target,rule,visits,score,darts,best_streak,accuracy,best_match_id,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',('key','public',f'p{i:02}',f'Player {i}','FR' if i%2==0 else 'GB','20','all',5,100+i,i+1,2,70,'m','2026-12-05'))
conn.execute('INSERT INTO challenge_best_scores(objective_key,scope_key,user_id,target,rule,visits,score,best_match_id) VALUES (?,?,?,?,?,?,?,?)',('key','official:private','hidden','20','all',5,9999,'m'))
conn.execute('INSERT INTO challenge_best_scores(objective_key,scope_key,user_id,target,rule,visits,score,best_match_id) VALUES (?,?,?,?,?,?,?,?)',('different','public','other','20','all',5,9999,'m'))
for asc in (True,False):
 cte=base.replace('${ordering}',f"score {'ASC' if asc else 'DESC'}, accuracy DESC, best_streak DESC, darts ASC")
 def run(index,*args):return conn.execute(cte+' '+queries[index],args).fetchall()
 allrows=run(0,'key','public','',9,0)
 assert len(allrows)==9 and allrows[0]['user_id']==('p00' if asc else 'p23')
 page=run(0,'key','public','',9,8);assert page[0]['standing_rank']==9
 personal=run(1,'key','public','','p00')[0];assert personal['standing_rank']==(1 if asc else 24)
 fr=run(0,'key','public','FR',9,0);assert all(r['country_code']=='FR' for r in fr)
 assert run(2,'key','public','FR')[0]['participants']==12
 assert run(1,'key','public','GB','p00')==[]
 assert run(2,'key','public','')[0]['participants']==24
print('D1 standings: ascending/descending, country, pagination, personal rank, scope isolation OK')
