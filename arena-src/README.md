Scripts that made `arena/`. They run offline, in this order, and use the folders written at their top: change them to yours first.

1. `gcc -O3 -fopenmp -shared -fPIC rt.c -o ray.so -lm`: the small ray tracer used for shadows and light (`rt.py` calls it).
2. `soldier.py` (people, from the MakeHuman base mesh read by `mhlib.py`), then `packs.py` and `lod.py` -> `man.bin.gz`, `manlo.bin.gz`. The knee pads are then shared half and half between thigh and shin.
3. `gun.py`, `fp.py "(.1,-.1,-.1,.6,.3,.2)"` (the hands around the rifle) -> `rifle.bin.gz`.
4. `tex.py` -> `mat.webp`, `rel.webp`. 5. `world.py` -> `world.bin.gz`, `light.webp`, `sun.webp`. 6. `sounds.py` -> `sounds.bin`.
