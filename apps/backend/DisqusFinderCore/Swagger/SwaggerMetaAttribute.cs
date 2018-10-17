using System;

namespace DisqusFinderCore.Swagger
{
    [AttributeUsage(AttributeTargets.Method)]
    public sealed class SwaggerMetaAttribute : Attribute
    {
        public SwaggerMetaAttribute(string operationId)
        {
            OperationId = operationId;
        }
        public string OperationId { get; }
    }
}