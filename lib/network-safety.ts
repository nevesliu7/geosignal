import { BlockList, isIP } from "node:net";

const blocked = new BlockList();

[["0.0.0.0",8],["10.0.0.0",8],["100.64.0.0",10],["127.0.0.0",8],["169.254.0.0",16],["172.16.0.0",12],["192.0.0.0",24],["192.0.2.0",24],["192.168.0.0",16],["198.18.0.0",15],["198.51.100.0",24],["203.0.113.0",24],["224.0.0.0",4],["240.0.0.0",4]].forEach(([address,prefix])=>blocked.addSubnet(address as string,prefix as number,"ipv4"));
[["::",128],["::1",128],["fc00::",7],["fe80::",10],["ff00::",8],["2001:db8::",32]].forEach(([address,prefix])=>blocked.addSubnet(address as string,prefix as number,"ipv6"));

function mappedIpv4(address:string) {
  const dotted = address.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i)?.[1];
  if (dotted) return dotted;
  const hexadecimal = address.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (!hexadecimal) return null;
  const high = Number.parseInt(hexadecimal[1],16);
  const low = Number.parseInt(hexadecimal[2],16);
  return `${high>>8}.${high&255}.${low>>8}.${low&255}`;
}

export function isPrivateAddress(address:string) {
  const mapped = mappedIpv4(address);
  if (mapped) return blocked.check(mapped,"ipv4");
  const family = isIP(address);
  return family === 4 ? blocked.check(address,"ipv4") : family === 6 ? blocked.check(address,"ipv6") : true;
}

export const normalizeUrlHostname = (hostname:string) => hostname.replace(/^\[|\]$/g,"").toLowerCase();
