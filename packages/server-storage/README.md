# Image storage

All servers must use the same `IMG_FOLDER` (use an absolute path when their working directories differ). The filesystem must support hard links and the directory must be writable only by trusted processes. `open` returns a lazy, path-backed `BunFile`; the existence check does not pin the file open. Deployments with untrusted directory writers need descriptor-backed reads.

`write` gives its producer a private staging path. Finish writing and validate the output before returning from the producer. The package checks that the output is a nonempty regular file and publishes it with an atomic no-overwrite hard link. Staging is within the same filesystem but cannot be served by the image routes.

GraphQL validates and publishes the image before inserting the database row. An insert failure triggers best-effort file removal. A process crash can leave staging data or a published file without a row; a lost database commit acknowledgement can make the transaction outcome ambiguous. Publication is atomic for readers, but it does not provide power-loss durability or a joint filesystem/database transaction. There is no automatic reconciliation.

Remote imports spool the input to disk, then detect the format from the staged file before converting it with Sharp. Yoga's multipart parser calls `request.formData()` before the resolver receives its `File`; streaming that file avoids another full copy but does not make multipart parsing end-to-end streamed. Sharp still manages its own memory and an in-flight native conversion may finish after a client disconnects.
