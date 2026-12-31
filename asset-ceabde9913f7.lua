local pool={
 function() return nil end,
 function() return true end,
 function() return false end,
 function() return 0 end,
 function() return 'abc' end,
 function() return {} end,
 function() return {x=3} end,
 function() return {x=false} end,
 function() local t={} t.x=t return t end,
 function() return setmetatable({},{__index=function(t,k) return t end}) end,
 function() return setmetatable({},{__index=function() error('blocked') end}) end,
 function() return {x={x={x={x={x=12}}}}} end
}
local compare=0
for len=1,7 do
  for mask=1,(1<<len)-1 do
    local code='local t=...; return t'
    local ref='local t=...; '
    for pos=0,len-1 do
      local optional=mask&(1<<pos)~=0
      code=code..(optional and '?.x' or '.x')
      if optional then ref=ref..'if t==nil then return nil end; ' end
      ref=ref..'t=t.x; '
    end
    local f=assert(load(code))
    local g=assert(load(ref..'return t'))
    for i,factory in ipairs(pool) do
      local obj=factory()
      local oka,a=pcall(f,obj)
      local okb,b=pcall(g,obj)
      assert(oka==okb and (not oka or rawequal(a,b)),code..' #'..i)
      compare=compare+1
    end
  end
end
print("compare",os.getenv('LUA_OPT_MODE'),compare)
