local m=arg[1]
for _,n in ipairs({2,4}) do
  local fields=n==2 and {'item','icon'} or {'bag','slot','item','icon'}
  local src='return function(s) '
  if m=='A' then
    src=src..'local t=s; '
    for _,field in ipairs(fields) do
      src=src..'if t==nil then return nil end; t=t.'..field..'; '
    end
    src=src..'return t end'
  else
    src=src..'return s?.'..table.concat(fields,'?.')..' end'
  end
  local f=assert(load(src,'=read'))()
  local file=assert(io.open(m..n..'.luac','wb'))
  file:write(string.dump(f))
  file:close()
end
