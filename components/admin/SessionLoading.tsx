import styles from "./SessionLoading.module.css";

export default function SessionLoading() {
  return (
    <main className={styles.screen}>
      <div className={styles.content}>
        <svg aria-hidden="true" viewBox="0 0 200 154" fill="none">
          <defs>
            <linearGradient id="brass" x2="1" y2=".6">
              <stop stopColor="#cb8830" />
              <stop offset=".45" stopColor="#ffe6a0" />
              <stop offset="1" stopColor="#e2a541" />
            </linearGradient>
          </defs>
          <g stroke="url(#brass)" strokeWidth="3" strokeLinecap="round">
            <path d="M36 119h128l-10 8H46z" />
            <g className={styles.lid}>
              <path
                d="M46 110a54 54 0 0 1 108 0z"
                fill="#edbb59"
                fillOpacity=".07"
              />
              <path stroke="#ffe3a0" d="M60 96q5-16 22-24M100 55v-7m-7 0h14" />
            </g>
          </g>
          <g stroke="#ffe3a0" strokeWidth="2" strokeLinecap="round">
            <path className={styles.steam} d="M85 43q-6-5 0-10t0-10" />
            <path className={styles.steam} d="M100 33q-6-5 0-10t0-10" />
            <path className={styles.steam} d="M115 43q-6-5 0-10t0-10" />
          </g>
          <path
            className={styles.spark}
            fill="#ffe3a0"
            d="M151 42q0 11 9 11-9 0-9 11 0-11-9-11 9 0 9-11M44 68q0 7 6 7-6 0-6 7 0-7-6-7 6 0 6-7"
          />
        </svg>
        <h1>
          Wak Man <span>Catering</span>
        </h1>
        <div className={styles.track} aria-hidden="true" />
        <p role="status">Menyemak sesi…</p>
      </div>
    </main>
  );
}
