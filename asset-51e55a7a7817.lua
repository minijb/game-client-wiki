local N=tonumber(arg[1]) or 2048000
local rounds=tonumber(arg[2]) or 12
local function loadSet(n)
  local t={}
  for _,m in ipairs{'A','B','C','D'} do t[m]=assert(loadfile(m..n..'.luac','b')) end
  return t
end
local f2=loadSet(2)
local f4=loadSet(4)
local hit={item={icon=17}}
local miss={}
local mt=setmetatable({},{__index=function(_,k) return hit[k] end})
local hit4={bag={slot=hit}}
local miss4={bag={slot={}}}
local data={
  {'hit2',f2,hit,nil,0},
  {'rootNil2',f2,nil,nil,0},
  {'itemNil2',f2,miss,nil,0},
  {'mix25',f2,hit,nil,4},
  {'mix50',f2,hit,miss,2},
  {'meta2',f2,mt,nil,0},
  {'hit4',f4,hit4,nil,0},
  {'itemNil4',f4,miss4,nil,0}
}
local function loop(f,items,n)
  local sum=0
  for i=1,n do
    local v=f(items[i & 255])
    if v then sum=sum+v end
  end
  return sum
end
local function run(record)
  local name,fn,x,y,step=table.unpack(record,1,5)
  local items={}
  local expected=0
  for i=0,255 do
    if step>0 and i%step==0 then items[i]=y else items[i]=x end
    expected=expected+(fn.A(items[i]) or 0)
  end
  for _,m in ipairs{'A','B','C','D'} do
    assert(loop(fn[m],items,256*512)==expected*512)
  end
  collectgarbage('collect')
  collectgarbage('stop')
  local order={'ABCD','BDAC','CADB','DCBA'}
  for rep=1,rounds do
    for m in order[(rep-1)%4+1]:gmatch('.') do
      local start=os.clock()
      local check=loop(fn[m],items,N)
      local dt=os.clock()-start
      assert(check==expected*N/256)
      print(name,rep,m,('%.3f'):format(dt*1000),check)
    end
  end
  collectgarbage('restart')
end
for _,d in ipairs(data) do run(d) end
