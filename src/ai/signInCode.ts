import type { Uri } from 'vscode';

// Accept only the callback for this sign-in attempt. The server separately
// verifies the original proof when exchanging the single-use code.
export function signInCode(
  uri: Pick<Uri, 'scheme' | 'authority' | 'path' | 'fragment'>,
  scheme: string,
  challenge: string,
) {
  if (
    uri.scheme !== scheme ||
    uri.authority.toLowerCase() !== 'lenex.code-insights' ||
    uri.path !== '/sign-in/' + challenge ||
    !/^[a-f0-9]{64}$/.test(uri.fragment)
  ) {
    return;
  }
  return uri.fragment;
}
