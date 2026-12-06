# Network and Deployment (Gian's laptop as host)

Host Wi-Fi IPv4: 192.168.100.11 (changes if the Wi-Fi or router restarts; the WSL adapter address 172.21.160.1 is internal and not used by other laptops).

```mermaid
flowchart LR
  subgraph LAN [Group Wi-Fi 192.168.100.0/24]
    C[Cashier POS laptop]
    D[Kitchen Display laptop]
    T[TV Display laptop]
  end
  subgraph HOST [Gian's laptop 192.168.100.11]
    K[Kiosk Vite :5173]
    G[Kong :8000]
    B[Backend :3001]
    E[ERPNext + HRMS :8080]
  end
  C --> G
  D --> G
  T --> G
  K --> G
  G --> B
  B --> E
```

| Service | Port | Reachable from |
|---|---|---|
| Kong proxy | 8000 | Whole LAN (Windows firewall rule allows TCP 8000, network profile Private) |
| Kong admin | 8001 | Host only |
| Backend | 3001 | Docker network and host |
| ERPNext | 8080 | Host only |
| Kiosk (Vite) | 5173 | Host browser |
