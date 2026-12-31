local mode = os.getenv("LUA_OPT_MODE")
local tested = 0
local function test(label, fn)
  local ok,msg = pcall(fn)
  if not ok then error(label .. " " .. tostring(msg)) end
  tested = tested+1
end
local function icon(s) return s?.item?.icon end
local function mixed(s) return s?.item.icon end
local function expectError(f, arg)
  local ok, why = pcall(f,arg)
  assert(not ok and why:match("index"), tostring(why))
end
local function returns(v) return v end
test('first nil',function() assert(icon(nil)==nil and select('#', icon(nil)) == 1) end)
test('missing',function() assert(icon({})==nil and icon({item={}})==nil) end)
test('hit',function() assert(icon({item={icon='gem'}})=='gem') end)
test('false leaf',function() assert(icon({item={icon=false}})==false) end)
test('false mid',function() expectError(icon,{item=false}) end)
test('number receiver',function() expectError(icon,3) end)
test('plain suffix',function() assert(mixed(nil)==nil) expectError(mixed,{}) end)
test('parentheses',function() expectError(function(s) return (s?.item).icon end,nil) end)
test('one lookup',function()
  local calls,reads=0,0
  local mt={__index=function(_,k) reads=reads+1 assert(k=="item") return {icon="gem"..reads} end}
  local function get() calls=calls+1 return setmetatable({},mt), 4 end
  assert(get()?.item?.icon=="gem1" and calls==1 and reads==1)
end)
test('table index',function() assert(icon(setmetatable({},{__index={item={icon=17}}}))==17) end)
test('index raises',function()
  local marker={}
  local ok,v=pcall(icon,setmetatable({}, {__index=function() error(marker) end}))
  assert(not ok and v==marker)
end)
test('yield then hit',function()
  local mt2={__index=function(_,key) coroutine.yield(key) return 'gem' end}
  local mt1={__index=function(_,key) coroutine.yield(key) return setmetatable({},mt2) end}
  local co=coroutine.create(function() return icon(setmetatable({},mt1)) end)
  for _,want in ipairs{'item','icon','gem'} do
    local ok,v=coroutine.resume(co)
    assert(ok and v==want, tostring(v))
  end
  assert(coroutine.status(co)=='dead')
end)
test('yield then miss',function()
  local t=setmetatable({}, {__index=function(_,k) coroutine.yield(k) return nil end})
  local co=coroutine.create(function() return icon(t) end)
  local ok,k=coroutine.resume(co)
  assert(ok and k=='item')
  local ok2,v=coroutine.resume(co)
  assert(ok2 and v==nil and coroutine.status(co)=='dead')
end)
test('receiver unchanged',function()
  local s={item={icon=42}}
  local t=s
  local a,b,c=s?.item?.icon, s?.item, s
  assert(t==s and a==42 and b==s.item and c==t)
end)
test('conditions',function()
  local s = nil
  assert((s?.item?.icon or 'none')=='none')
  local a = {item={icon=7}}
  assert(a?.item?.icon + 3 == 10)
  assert((s or a)?.item?.icon == 7)
  assert(returns(a?.item?.icon) == 7 and (not s?.item))
end)
test('literal and comment',function()
  local x='?.' -- ?.
  assert(x=="?.")
end)
test('upvalue',function()
  local s={item={icon=23}}
  assert((function() return s?.item?.icon end)()==23 and s.item.icon==23)
end)
test('out of range constant',function()
  local init={}
  for i=1,300 do init[i]=string.format('%q','field'..i) end
  local f=assert(load('local t = {...}; local q={'..table.concat(init,',')..'}; return t[1]?.item?.icon'))
  assert(f({item={icon='ok'}})=='ok' and f(nil)==nil)
end)
test('long key',function()
  local k=('a'):rep(60)
  local f=assert(load('local x=...; return x?.'..k..'?.icon'))
  assert(f({[k]={icon=6}})==6 and f(nil)==nil)
end)
for _,src in ipairs{'s?.item=1','return s?.','return s? .item','return s?[1]','return s?.item[1]','return s?.item()','return s?.item:f()'} do
   test('bad '..src,function() assert(load(src)==nil) end)
end
test('max inline span',function()
  local p='local x=...; return x'..('?.x'):rep(256)
  local t={} t.x=t
  local f=assert(load(p))
  assert(f(nil)==nil and f(t)==t)
  local g,e=load(p..'?.x')
  if mode=='D' then assert(not g and e:match('inline jump range')) else assert(g(t)==t and g(nil)==nil) end
end)
test('roundtrip',function()
  local f=assert(load(string.dump(icon),nil,'b'))
  assert(f({item={icon=233}})==233 and f(nil)==nil)
end)
print('PASS', mode,tested)
