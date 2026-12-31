local function count(fn, val)
  local n = 0
  local function hook()
    if debug.getinfo(2,"f").func == fn then n = n + 1 end
  end
  debug.sethook(hook, "", 1)
  local r=fn(val)
  debug.sethook()
  return n
end
for _,m in ipairs({'A','B','C','D'}) do
  local f=assert(loadfile(m..'2.luac', 'b'))
  print(m, count(f,{item={icon=1}}),count(f,{}),count(f,nil))
end
