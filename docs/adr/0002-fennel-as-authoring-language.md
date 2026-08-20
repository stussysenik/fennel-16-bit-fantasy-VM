# Fennel as the Authoring Language

We chose Fennel over raw Lua because its Lisp syntax, macro system, and immutable-by-default data structures make domain invariants explicit at the language level. Fennel compiles to Lua, so we get LuaJIT performance in the VM while giving developers a more expressive, safer language. The cost: we depend on the Fennel compiler toolchain and must maintain the transpilation layer. The benefit: cartridges are more concise, macros allow domain-specific abstractions (like `(defbutton :up 0)`), and the community that likes Lisp will self-select into our platform.
