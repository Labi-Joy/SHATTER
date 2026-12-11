import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { network } from 'hardhat'

const { ethers } = await network.connect()
const [deployer] = await ethers.getSigners()
const { chainId } = await ethers.provider.getNetwork()
console.log('Deployer', deployer.address, 'balance', ethers.formatEther(await ethers.provider.getBalance(deployer.address)), 'on chain', chainId)

// Price fees ourselves: Amoy's base fee swings, and the defaults can leave a
// deploy stuck below the 25 gwei tip floor. A doubled tip also replaces any
// earlier deploy still waiting at the same nonce.
const nonce = await ethers.provider.getTransactionCount(deployer.address, 'latest')
const pending = await ethers.provider.getTransactionCount(deployer.address, 'pending')
const base = (await ethers.provider.getBlock('latest'))!.baseFeePerGas ?? 0n
const floor = chainId === 80002n ? ethers.parseUnits('30', 'gwei') : 0n
const suggested = (await ethers.provider.getFeeData()).maxPriorityFeePerGas ?? 0n
const tip = (suggested > floor ? suggested : floor) * 2n
const fees = { maxPriorityFeePerGas: tip, maxFeePerGas: base * 3n + tip }
console.log('Fees: base', ethers.formatUnits(base, 'gwei'), 'gwei, tip', ethers.formatUnits(tip, 'gwei'), 'gwei, nonce', nonce, pending > nonce ? `(replacing ${pending - nonce} stuck)` : '')

const game = await ethers.deployContract('Shatter', { ...fees, nonce })
console.log('Deploy sent', game.deploymentTransaction()!.hash, '- waiting for it to land...')
// Cancel any other stuck transactions with empty self-transfers at the same nonces.
for (let n = nonce + 1; n < pending; n++) {
  const tx = await deployer.sendTransaction({ to: deployer.address, value: 0n, nonce: n, ...fees })
  console.log('Cancelled stuck nonce', n, 'with', tx.hash)
}
await game.waitForDeployment()
const address = await game.getAddress()
console.log('Shatter deployed at', address)

// One entry per chain, so the app can offer every network Shatter lives on.
const file = '../app/src/chain/deployments.json'
const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
all[String(chainId)] = { address, block: await ethers.provider.getBlockNumber() }
writeFileSync(file, JSON.stringify(all, null, 2) + '\n')

const artifact = JSON.parse(readFileSync('artifacts/contracts/Shatter.sol/Shatter.json', 'utf8'))
writeFileSync('../app/src/chain/abi.json', JSON.stringify(artifact.abi, null, 2) + '\n')
console.log(`Wrote app/src/chain/deployments.json. Verify with: npx hardhat verify --network ${chainId === 80002n ? 'amoy' : 'sepolia'} ${address}`)
