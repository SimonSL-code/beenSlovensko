import { Link } from 'react-router-dom'

const REPO = 'https://github.com/SimonSL-code/beenSlovensko/issues'

export function Privacy() {
  return (
    <div className="page narrow legal">
      <h1>Ochrana súkromia</h1>
      <p className="muted small">Platné od 8. 12. 2026</p>

      <p>
        Been Slovensko je nekomerčný projekt, ktorý prevádzkuje <strong>Šimon Lešiga</strong> ako súkromná osoba. Snažíme sa zbierať čo najmenej údajov a nič
        nepredávame ani nezdieľame na reklamu. Otázky a žiadosti posielaj cez <a href={REPO}>GitHub</a>.
      </p>

      <h2>Bez prihlásenia</h2>
      <p>
        Návštevy, zoznam „Chcem navštíviť“ a nastavenia sa ukladajú iba v tvojom prehliadači. Na náš server sa nič neposiela, kým sa neprihlásiš.
      </p>

      <h2>Čo ukladáme po prihlásení</h2>
      <ul>
        <li>e-mail – len na prihlásenie, nikde ho nezobrazujeme,</li>
        <li>používateľské a zobrazované meno,</li>
        <li>navštívené miesta s dátumom a príznakom, či bola návšteva overená polohou,</li>
        <li>zoznam „Chcem navštíviť“ a ľudí, ktorých sleduješ,</li>
        <li>poznámky a fotky v tvojom denníku,</li>
        <li>návrhy nových miest a hlásenia chýb, ktoré pošleš.</li>
      </ul>

      <h2>Poloha a fotky</h2>
      <p>
        Polohu zisťujeme, iba keď klikneš na „V okolí“ alebo „check-in“. Vzdialenosť sa vypočíta v tvojom prehliadači a poloha sa nikam neukladá – uloží sa len
        to, že návšteva bola overená. Fotky do denníka sa pred nahraním zmenšia v prehliadači, čím sa z nich odstránia aj metadáta (napr. GPS súradnice).
      </p>

      <h2>Kto čo vidí</h2>
      <ul>
        <li>
          <strong>Verejný profil</strong> (zapína sa v Účte): meno, navštívené miesta s dátumami, počet sledujúcich, pozícia v rebríčku. Ľudia, ktorí ťa sledujú,
          vidia tvoje nové návštevy v aktivite.
        </li>
        <li>
          <strong>Súkromný profil:</strong> tvoje návštevy vidíš len ty.
        </li>
        <li>
          <strong>Poznámky a fotky v denníku</strong> vidíš vždy len ty.
        </li>
      </ul>

      <h2>Kde sú údaje</h2>
      <ul>
        <li>
          <strong>Supabase</strong> – databáza, prihlasovanie a fotky, dátové centrum vo Frankfurte (EÚ).
        </li>
        <li>
          <strong>Vercel</strong> – hosting webu a anonymná štatistika návštevnosti bez cookies.
        </li>
        <li>
          Mapy načítavame z <strong>Freemap.sk</strong> a <strong>OpenStreetMap</strong>, fotky a popisy z <strong>Wikimedia / Wikipédie</strong>. Tieto služby
          vidia tvoju IP adresu tak ako pri bežnom prezeraní webu.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>Nepoužívame reklamné ani sledovacie cookies. Prehliadač si pamätá len prihlásenie a tvoje nastavenia (localStorage).</p>

      <h2>Prečo a ako dlho</h2>
      <p>
        Údaje spracúvame, aby appka fungovala tak, ako si ju chceš používať (čl. 6 ods. 1 písm. b GDPR). Uchovávame ich, kým máš účet. Po zmazaní účtu sa
        vymaže všetko vrátane fotiek; zo záloh poskytovateľa zmiznú do niekoľkých dní.
      </p>

      <h2>Tvoje práva</h2>
      <p>
        Máš právo na prístup k údajom, ich opravu, vymazanie, prenesenie aj námietku. V <Link to="/ucet">Účte</Link> si môžeš svoje dáta kedykoľvek stiahnuť
        alebo účet zmazať. Ak máš pocit, že s údajmi nezaobchádzame správne, môžeš sa obrátiť na{' '}
        <a href="https://dataprotection.gov.sk" target="_blank" rel="noreferrer">
          Úrad na ochranu osobných údajov SR
        </a>
        .
      </p>

      <h2>Deti</h2>
      <p>Účet si môžu založiť ľudia od 16 rokov, mladší so súhlasom rodiča.</p>
    </div>
  )
}
