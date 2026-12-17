/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * SSRF (Server-Side Request Forgery) Guard
 * Strictly blocks requests to private networks, loopback addresses, cloud metadata endpoints,
 * and unsupported protocols.
 */
export class SsrfGuard {
  // Disallowed hosts
  private static BLOCKED_HOSTS = new Set([
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '::1',
    'metadata.google.internal',
    'instance-data',
    '169.254.169.254',
  ]);

  /**
   * Validates a URL against SSRF attack vectors
   * Throws Error if URL is invalid or targets restricted networks
   */
  public static validateUrl(inputUrl: string): URL {
    if (!inputUrl || typeof inputUrl !== 'string') {
      throw new Error('SSRF_GUARD: Invalid URL string provided');
    }

    let parsed: URL;
    try {
      parsed = new URL(inputUrl.trim());
    } catch {
      throw new Error('SSRF_GUARD: Malformed URL format');
    }

    // 1. Strict protocol enforcement
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`SSRF_GUARD: Protocol '${parsed.protocol}' is forbidden. Only HTTP and HTTPS allowed.`);
    }

    // 2. Reject credentials in URL (e.g. http://admin:pass@example.com)
    if (parsed.username || parsed.password) {
      throw new Error('SSRF_GUARD: Embedded credentials in URL are prohibited');
    }

    // 3. Port check (allow standard web ports 80, 443, 8080, 8443)
    if (parsed.port) {
      const portNum = parseInt(parsed.port, 10);
      const allowedPorts = [80, 443, 8080, 8443];
      if (!allowedPorts.includes(portNum)) {
        throw new Error(`SSRF_GUARD: Destination port ${portNum} is restricted`);
      }
    }

    // 4. Hostname check
    const hostname = parsed.hostname.toLowerCase();

    if (this.BLOCKED_HOSTS.has(hostname)) {
      throw new Error(`SSRF_GUARD: Access to host '${hostname}' is restricted by security policy`);
    }

    if (hostname.endsWith('.internal') || hostname.endsWith('.local') || hostname.endsWith('.localhost')) {
      throw new Error(`SSRF_GUARD: Access to internal domain '${hostname}' is blocked`);
    }

    // 5. Private and Reserved IPv4 addresses check
    if (this.isPrivateOrReservedIp(hostname)) {
      throw new Error(`SSRF_GUARD: Access to private network address '${hostname}' is blocked`);
    }

    return parsed;
  }

  /**
   * Helper to identify private IPv4 ranges, link-local, and loopback
   */
  public static isPrivateOrReservedIp(host: string): boolean {
    // Check standard dotted decimal IPv4 format
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const match = host.match(ipv4Regex);

    if (match) {
      const octet1 = parseInt(match[1], 10);
      const octet2 = parseInt(match[2], 10);
      const octet3 = parseInt(match[3], 10);
      const octet4 = parseInt(match[4], 10);

      if (octet1 > 255 || octet2 > 255 || octet3 > 255 || octet4 > 255) {
        return true; // Malformed octet treated as dangerous
      }

      // 127.0.0.0/8 (Loopback)
      if (octet1 === 127) return true;

      // 10.0.0.0/8 (Class A private)
      if (octet1 === 10) return true;

      // 172.16.0.0/12 (Class B private: 172.16.x.x - 172.31.x.x)
      if (octet1 === 172 && octet2 >= 16 && octet2 <= 31) return true;

      // 192.168.0.0/16 (Class C private)
      if (octet1 === 192 && octet2 === 168) return true;

      // 169.254.0.0/16 (Link-local & Cloud Metadata 169.254.169.254)
      if (octet1 === 169 && octet2 === 254) return true;

      // 0.0.0.0/8 (Current network)
      if (octet1 === 0) return true;

      // 100.64.0.0/10 (Carrier Grade NAT)
      if (octet1 === 100 && octet2 >= 64 && octet2 <= 127) return true;

      // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved)
      if (octet1 >= 224) return true;
    }

    // IPv6 checks
    if (host.includes(':')) {
      if (host === '::1' || host === '::' || host.startsWith('fe80:') || host.startsWith('fc00:') || host.startsWith('fd00:')) {
        return true;
      }
    }

    return false;
  }
}
