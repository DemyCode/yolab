FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
RUN apk add --no-cache wireguard-tools iproute2 nftables
COPY entrypoint.sh /entrypoint.sh
COPY firewall.sh /firewall.sh
RUN chmod +x /entrypoint.sh /firewall.sh
ENTRYPOINT ["/entrypoint.sh"]
