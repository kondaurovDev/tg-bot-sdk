/**
 * @module card
 * The side pane in real mode: a link to the live bot in Telegram, or the
 * invitation to connect one.
 */
export const RealBotCard = ({
  name,
  onConnect
}: {
  name: string | undefined
  onConnect(): void
}) => (
  <div className="pg-real-card">
    <div className="pg-real-icon">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
        <path d="M2.4 21.6 22.8 12 2.4 2.4l.01 7.2 14.4 2.4-14.4 2.4z" />
      </svg>
    </div>
    {name === undefined ? (
      <>
        <h2 className="pg-real-title">Connect your bot</h2>
        <p className="pg-real-text">
          Paste a token from BotFather to run the code against your real Telegram bot.
        </p>
        <button type="button" className="pg-button-primary" onClick={onConnect}>
          Connect bot
        </button>
      </>
    ) : (
      <>
        <h2 className="pg-real-title">Your bot is live</h2>
        <p className="pg-real-text">
          Open it in Telegram and send a message — updates show up in the console below.
        </p>
        <a
          className="pg-button-primary"
          href={`https://t.me/${name}`}
          target="_blank"
          rel="noopener"
        >
          Open @{name}
        </a>
      </>
    )}
  </div>
)
