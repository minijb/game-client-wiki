-- Lua 5.1 / 5.4. Plain tables only. No reliance on the order of pairs.
local function sample()
    return { [1] = "A", [2] = false, [3] = "C", label = "bag" }
end

local function visit(iter, t)
    local rows = {}
    for k, v in iter(t) do
        rows[#rows + 1] = tostring(k) .. "=" .. tostring(v)
    end
    local raw = table.concat(rows, ",")
    table.sort(rows) -- Only for comparing this fixture's small set of keys.
    return raw, table.concat(rows, ",")
end

local function run(name, missing, expected_i, expected_p)
    local t = sample()
    if missing then t[missing] = nil end
    local i = visit(ipairs, t)
    local p, sorted = visit(pairs, t)
    print(name .. " | ipairs=[" .. i .. "] | pairs(raw)=[" .. p .. "]")
    assert(i == expected_i, name .. ": ipairs result")
    assert(sorted == expected_p, name .. ": pairs entries")
end

print(_VERSION)
run("dense", nil, "1=A,2=false,3=C", "1=A,2=false,3=C,label=bag")
run("gap-2", 2, "1=A", "1=A,3=C,label=bag")
run("gap-1", 1, "", "2=false,3=C,label=bag")
print("PASS: 3 cases, 6 checks")
