"""Run on an isolated machine. No network requests."""
import tempfile,datetime as dt,os,time,platform,resource
from unittest.mock import patch
from pathlib import Path
import refresh
start=dt.date(2026,1,1)
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'source.csv'
 with p.open('w') as f:
  f.write('Date received,Complaint ID,Product,Company,Issue\n')
  for i in range(1000000):
   f.write(f'{start+dt.timedelta(days=i%84)},{i},Credit card,Company {i//84%100},Issue {i//8400%5}\n')
 t=time.perf_counter()
 with patch.object(refresh.urllib.request,'urlopen',side_effect=lambda *args,**kwargs:p.open('rb')):
  data=refresh.fetch(start,start+dt.timedelta(days=83))
 elapsed=time.perf_counter()-t
 assert data['total']==1000000==sum(x[4] for x in data['rows'])
 print(platform.machine(),platform.python_version(),len(data['rows']),round(elapsed,3),resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
