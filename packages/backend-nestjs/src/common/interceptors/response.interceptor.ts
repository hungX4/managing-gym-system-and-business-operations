import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { SKIP_TRANSFORM_KEY } from '../decorators/skip-transform.decorator';

export interface StandardResponse<T> {
    statusCode: number;
    message: string;
    data: T;
    meta?: any;
}

@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<T, StandardResponse<T> | T> {
    constructor(private readonly reflector: Reflector) { }

    intercept(context: ExecutionContext, next: CallHandler): Observable<StandardResponse<T> | T> {
        const skipTransform = this.reflector.getAllAndOverride<boolean>(SKIP_TRANSFORM_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (skipTransform) {
            return next.handle();
        }

        const response = context.switchToHttp().getResponse();
        const statusCode = response.statusCode;

        return next.handle().pipe(
            map((data) => {
                // Hỗ trợ trường hợp Controller cố tình trả về { message, data }
                const isCustomFormat = data && typeof data === 'object' && ('data' in data || 'message' in data);

                return {
                    statusCode,
                    message: isCustomFormat && data.message ? data.message : 'Success',
                    data: isCustomFormat && data.data !== undefined ? data.data : data,
                    ...(data && data.meta ? { meta: data.meta } : {}),
                };
            }),
        );
    }
}