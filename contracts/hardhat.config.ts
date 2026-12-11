import fhevmPlugin from '@fhevm/hardhat-plugin-v3'
import hardhatToolboxMochaEthers from '@nomicfoundation/hardhat-toolbox-mocha-ethers'
import { configVariable, defineConfig } from 'hardhat/config'

export default defineConfig({
  plugins: [hardhatToolboxMochaEthers, fhevmPlugin],
  solidity: {
    version: '0.8.27',
    settings: { evmVersion: 'cancun', optimizer: { enabled: true, runs: 200 }, viaIR: true },
  },
  verify: { etherscan: { apiKey: configVariable('ETHERSCAN_API_KEY') } },
  networks: {
    sepolia: {
      type: 'http',
      chainType: 'l1',
      url: configVariable('SEPOLIA_RPC_URL'),
      accounts: [configVariable('DEPLOYER_PRIVATE_KEY')],
    },
    // Zama's other testnet: ~2s blocks, so each step lands much sooner.
    amoy: {
      type: 'http',
      chainType: 'l1',
      url: 'https://polygon-amoy-bor-rpc.publicnode.com',
      accounts: [configVariable('DEPLOYER_PRIVATE_KEY')],
    },
  },
})
