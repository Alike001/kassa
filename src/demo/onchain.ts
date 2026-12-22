// Sends a contract call to the ledger even when simulation says it will fail,
// so a refused robbery leaves a transaction hash anyone can look up.
import * as S from '@stellar/stellar-sdk';
import { PASSPHRASE, build, submit } from '../chain.ts';

function invocation(contract: string, method: string, args: S.xdr.ScVal[]) {
  return new S.xdr.InvokeContractArgs({ contractAddress: new S.Address(contract).toScAddress(), functionName: method, args });
}

/**
 * Prepares `standIn` (the same call with arguments that pass, touching the
 * same ledger entries), then submits the real arguments with its footprint
 * and fees. The source account signs as the caller.
 */
export async function refusedOnChain(source: S.Keypair, contract: string, method: string, real: S.xdr.ScVal[], standIn: S.xdr.ScVal[]) {
  const prepared = await build(source, [new S.Contract(contract).call(method, ...standIn)]);
  const auth = new S.xdr.SorobanAuthorizationEntry({
    credentials: S.xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: new S.xdr.SorobanAuthorizedInvocation({
      function: S.xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(invocation(contract, method, real)),
      subInvocations: [],
    }),
  });
  const op = S.Operation.invokeHostFunction({ func: S.xdr.HostFunction.hostFunctionTypeInvokeContract(invocation(contract, method, real)), auth: [auth] });
  // Same account, sequence, footprint and fees as the prepared stand-in; only the call differs.
  // (cloneFrom in stellar-sdk 17 drops the Soroban data, so it is passed back in.)
  const sorobanData = (prepared.toEnvelope() as unknown as { value: { tx: { ext: { sorobanData: S.xdr.SorobanTransactionData } } } }).value.tx.ext.sorobanData;
  const inclusionFee = String(Number(prepared.fee) - Number(sorobanData.resourceFee));
  const tx = S.TransactionBuilder.cloneFrom(prepared, { networkPassphrase: PASSPHRASE, fee: inclusionFee, sorobanData })
    .clearOperations().addOperation(op).build();
  tx.sign(source);
  return submit(tx);
}
