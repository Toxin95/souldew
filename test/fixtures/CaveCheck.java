// #89: SoulLinkBridge.keepCaveOfOrigin on a stand-in RomHandler (a Proxy: the main game legendaries and the game's own
// statics) – compiled and run by test/oraslegend.test.mjs when a JDK is there.
import com.dabomstew.pkrandom.pokemon.Pokemon;
import com.dabomstew.pkrandom.pokemon.StaticEncounter;
import com.dabomstew.pkrandom.romhandlers.RomHandler;
import java.lang.reflect.Proxy;
import java.util.*;

public class CaveCheck {
    static Pokemon mon(int n) { Pokemon p = new Pokemon(); p.number = n; return p; }
    static StaticEncounter se(Pokemon p, int lvl) { StaticEncounter s = new StaticEncounter(p); s.level = lvl; return s; }
    static RomHandler fake(List<Integer> legends, List<StaticEncounter> original) {
        return (RomHandler) Proxy.newProxyInstance(CaveCheck.class.getClassLoader(), new Class<?>[]{RomHandler.class}, (o, m, a) -> {
            switch (m.getName()) {
                case "hasMainGameLegendaries": return legends != null;
                case "getMainGameLegendaries": return legends;
                case "getStaticPokemon": return new ArrayList<>(original);
                default: throw new UnsupportedOperationException(m.getName());
            }
        });
    }
    static void check(boolean ok, String what) { if (!ok) throw new AssertionError(what); System.out.println("ok   " + what); }
    public static void main(String[] args) {
        Pokemon kyogre = mon(382), groudon = mon(383), rayquaza = mon(384), latias = mon(380), pikachu = mon(25), mew = mon(151), ditto = mon(132);
        StaticEncounter ky = se(kyogre, 45); ky.linkedEncounters.add(se(kyogre, 45));
        List<StaticEncounter> orig = Arrays.asList(se(latias, 30), ky, se(rayquaza, 70), se(groudon, 50));
        // Alpha Sapphire: Kyogre (Cave of Origin) comes back, the rest as randomized – Groudon (post-game) too
        List<StaticEncounter> rnd = Arrays.asList(se(pikachu, 30), se(mew, 45), se(ditto, 70), se(pikachu, 50));
        List<StaticEncounter> out = SoulLinkBridge.keepCaveOfOrigin(fake(Arrays.asList(380, 382), orig), rnd);
        check(out.get(1) == ky && out.get(1).linkedEncounters.size() == 1, "AS: Kyogre kept with its linked encounter");
        check(out.get(0) == rnd.get(0) && out.get(2) == rnd.get(2) && out.get(3) == rnd.get(3), "AS: Latias/Rayquaza/Groudon statics as randomized");
        check(rnd.get(1).pkmn == mew, "the given list is not changed");
        // Omega Ruby: Groudon kept, Kyogre randomized
        out = SoulLinkBridge.keepCaveOfOrigin(fake(Arrays.asList(381, 383), orig), rnd);
        check(out.get(3) == orig.get(3) && out.get(1) == rnd.get(1), "OR: Groudon kept, Kyogre randomized");
        // a second write with the same species but another level (a level modifier): written as given
        List<StaticEncounter> lv = Arrays.asList(se(pikachu, 30), se(kyogre, 60), se(ditto, 70), se(pikachu, 50));
        out = SoulLinkBridge.keepCaveOfOrigin(fake(Arrays.asList(380, 382), orig), lv);
        check(out.get(1) == lv.get(1) && out.get(1).level == 60, "AS: Kyogre at another level stays as given");
        // X/Y (Xerneas 716): nothing changes
        out = SoulLinkBridge.keepCaveOfOrigin(fake(Arrays.asList(716), orig), rnd);
        check(out == rnd, "X/Y: list as it is");
        out = SoulLinkBridge.keepCaveOfOrigin(fake(null, orig), rnd);
        check(out == rnd, "no main game legendaries: list as it is");
        System.out.println("all passed");
    }
}
