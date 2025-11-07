// scripts/startGanache.js
require('dotenv').config();
const Ganache = require('ganache');

const MNEMONIC = process.env.MNEMONIC || "test test test test test test test test test test test junk";
const HOST = process.env.GANACHE_HOST || '127.0.0.1';
const PORT = parseInt(process.env.GANACHE_PORT || '8545', 10);

// number of accounts you want
const TOTAL_ACCOUNTS = parseInt(process.env.GANACHE_TOTAL_ACCOUNTS || '2000', 10);

// default balance in wei as string (use a string so no precision loss).
// Example: "1000000000000000000000" -> 1000 ETH
const DEFAULT_BALANCE_WEI = process.env.GANACHE_DEFAULT_BALANCE_WEI || "1000000000000000000000";

(async () => {
  try {
    console.log('Starting Ganache programmatically with:');
    console.log({ HOST, PORT, TOTAL_ACCOUNTS, DEFAULT_BALANCE_WEI });

    const server = Ganache.server({
      logging: { quiet: false },
      wallet: {
        mnemonic: MNEMONIC,
        totalAccounts: TOTAL_ACCOUNTS,
        // pass a BigInt here; Ganache accepts BigInt for defaultBalance
        defaultBalance: BigInt(DEFAULT_BALANCE_WEI)
      },
      database: {
        dbPath: process.env.GANACHE_DB_PATH || './ganache-db', // persistent DB folder
        keepAliveTimeout: 0
      },
      chain: {
        chainId: parseInt(process.env.GANACHE_CHAIN_ID || '1337', 10),
      }
    });

    server.listen(PORT, HOST, (err, rpcServer) => {
      if (err) {
        console.error('Ganache failed to start:', err);
        process.exit(1);
      }
      console.log(`Ganache listening at http://${HOST}:${PORT}`);
    });

    // handle graceful shutdown
    const shutdown = async () => {
      console.log('Shutting down Ganache...');
      try { await server.close(); } catch (e) {}
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

  } catch (err) {
    console.error('startGanache error:', err);
    process.exit(1);
  }
})();
