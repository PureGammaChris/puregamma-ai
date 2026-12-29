FROM golang:1.23 AS build
WORKDIR /src
COPY . .
RUN go build -o /relay ./cmd/relay && go build -o /mock_upstream ./cmd/mock_upstream
FROM gcr.io/distroless/base-debian12
COPY --from=build /relay /relay
COPY --from=build /mock_upstream /mock_upstream
HEALTHCHECK CMD ["/relay"]
ENTRYPOINT ["/relay"]
