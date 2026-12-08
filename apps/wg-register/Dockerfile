FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
RUN apk add --no-cache wireguard-tools curl jq
COPY setup.sh /setup.sh
RUN chmod +x /setup.sh
ENTRYPOINT ["/bin/sh", "/setup.sh"]
