# AoT — Agent of Things (Laravel Rust, single binary `aot-hq`)
.PHONY: vendor-three dev test build run fmt clippy

# Download Three.js once and vendor it into public/vendor/three (no CDN at runtime).
vendor-three:
	@mkdir -p three-pack
	@cd three-pack && npm pack three@0.178.0 --silent
	@tar -xzf three-pack/three-0.178.0.tgz -C three-pack
	@mkdir -p public/vendor/three/examples/jsm/controls public/vendor/three/examples/jsm/utils
	@cp three-pack/package/build/three.module.min.js public/vendor/three/
	@cp three-pack/package/build/three.core.min.js public/vendor/three/
	@cp three-pack/package/examples/jsm/controls/OrbitControls.js public/vendor/three/examples/jsm/controls/
	@rm -rf three-pack
	@ls -la public/vendor/three public/vendor/three/examples/jsm/controls

dev:
	cargo run

test:
	cargo test

build:
	cargo build --release

run:
	./target/release/aot-hq

fmt:
	cargo fmt

clippy:
	cargo clippy --all-targets -- -D warnings
